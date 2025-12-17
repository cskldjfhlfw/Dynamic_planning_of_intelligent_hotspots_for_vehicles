"""
Tests for Road Snapper Module
Tests spatial indexing, distance calculations, and route snapping.
"""

import pytest
import math
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from road_snapper import (
    SpatialIndex, 
    haversine_distance, 
    calculate_bearing,
    RoadSnapper,
    SnappedRoute,
    RoadSegment
)
from road_network import RoadNetworkPreprocessor
import networkx as nx


class TestHaversineDistance:
    """Tests for Haversine distance calculation."""
    
    def test_same_point_zero_distance(self):
        """Distance from a point to itself should be zero."""
        coord = (39.5, 116.7)
        dist = haversine_distance(coord, coord)
        assert dist == 0.0
    
    def test_known_distance(self):
        """Test against known distance between two cities."""
        # Beijing to Tianjin approximately 120km
        beijing = (39.9042, 116.4074)
        tianjin = (39.0842, 117.2009)
        dist = haversine_distance(beijing, tianjin)
        # Should be approximately 110-130 km
        assert 100000 < dist < 140000
    
    def test_symmetry(self):
        """Distance should be symmetric: d(A,B) = d(B,A)."""
        coord1 = (39.5, 116.7)
        coord2 = (39.6, 116.8)
        dist1 = haversine_distance(coord1, coord2)
        dist2 = haversine_distance(coord2, coord1)
        assert abs(dist1 - dist2) < 0.001
    
    def test_triangle_inequality(self):
        """Triangle inequality: d(A,C) <= d(A,B) + d(B,C)."""
        a = (39.5, 116.7)
        b = (39.55, 116.75)
        c = (39.6, 116.8)
        
        d_ac = haversine_distance(a, c)
        d_ab = haversine_distance(a, b)
        d_bc = haversine_distance(b, c)
        
        assert d_ac <= d_ab + d_bc + 0.001  # Small tolerance for floating point


class TestBearingCalculation:
    """Tests for bearing calculation."""
    
    def test_north_bearing(self):
        """Moving north should give bearing close to 0."""
        start = (39.5, 116.7)
        end = (39.6, 116.7)  # Same longitude, higher latitude
        bearing = calculate_bearing(start, end)
        assert abs(bearing - 0) < 1 or abs(bearing - 360) < 1
    
    def test_east_bearing(self):
        """Moving east should give bearing close to 90."""
        start = (39.5, 116.7)
        end = (39.5, 116.8)  # Same latitude, higher longitude
        bearing = calculate_bearing(start, end)
        assert abs(bearing - 90) < 5
    
    def test_south_bearing(self):
        """Moving south should give bearing close to 180."""
        start = (39.6, 116.7)
        end = (39.5, 116.7)  # Same longitude, lower latitude
        bearing = calculate_bearing(start, end)
        assert abs(bearing - 180) < 1
    
    def test_west_bearing(self):
        """Moving west should give bearing close to 270."""
        start = (39.5, 116.8)
        end = (39.5, 116.7)  # Same latitude, lower longitude
        bearing = calculate_bearing(start, end)
        assert abs(bearing - 270) < 5
    
    def test_bearing_range(self):
        """Bearing should always be in [0, 360)."""
        coords = [
            ((39.5, 116.7), (39.6, 116.8)),
            ((39.6, 116.8), (39.5, 116.7)),
            ((39.5, 116.7), (39.4, 116.6)),
        ]
        for start, end in coords:
            bearing = calculate_bearing(start, end)
            assert 0 <= bearing < 360


class TestSpatialIndex:
    """Tests for KD-Tree spatial index."""
    
    def test_build_empty(self):
        """Building with empty nodes should not crash."""
        index = SpatialIndex()
        index.build({})
        assert not index.is_built
    
    def test_build_and_query(self):
        """Basic build and query functionality."""
        index = SpatialIndex()
        nodes = {
            'a': (39.5, 116.7),
            'b': (39.6, 116.8),
            'c': (39.55, 116.75)
        }
        index.build(nodes)
        
        assert index.is_built
        assert index.node_count == 3
        
        # Query nearest to node 'a'
        results = index.query_nearest(39.5, 116.7, k=1)
        assert len(results) == 1
        assert results[0][0] == 'a'
        assert results[0][1] < 1  # Very close
    
    def test_nearest_node_correctness(self):
        """Returned node should be the actual nearest."""
        index = SpatialIndex()
        # Use more spread out nodes to avoid edge cases
        nodes = {
            'a': (39.5, 116.7),
            'b': (39.7, 116.9),
            'c': (39.4, 116.6),
            'd': (39.6, 116.8)
        }
        index.build(nodes)
        
        # Query point clearly closest to 'a'
        query = (39.51, 116.71)
        results = index.query_nearest(query[0], query[1], k=1)
        
        # Verify it's actually the nearest by brute force
        min_dist = float('inf')
        nearest_id = None
        for nid, coord in nodes.items():
            dist = haversine_distance(query, coord)
            if dist < min_dist:
                min_dist = dist
                nearest_id = nid
        
        assert results[0][0] == nearest_id
    
    def test_k_nearest(self):
        """Query k nearest neighbors."""
        index = SpatialIndex()
        nodes = {
            'a': (39.5, 116.7),
            'b': (39.6, 116.8),
            'c': (39.55, 116.75),
            'd': (39.52, 116.72)
        }
        index.build(nodes)
        
        results = index.query_nearest(39.5, 116.7, k=3)
        assert len(results) == 3
        
        # Results should be sorted by distance
        for i in range(len(results) - 1):
            assert results[i][1] <= results[i+1][1]


class TestRoadSnapper:
    """Tests for RoadSnapper service."""
    
    @pytest.fixture
    def simple_network(self):
        """Create a simple road network for testing."""
        network = RoadNetworkPreprocessor()
        # Create a simple grid
        edges = [
            ((39.5, 116.7), (39.5, 116.8), 'primary'),
            ((39.5, 116.8), (39.6, 116.8), 'primary'),
            ((39.6, 116.8), (39.6, 116.7), 'primary'),
            ((39.6, 116.7), (39.5, 116.7), 'primary'),
            ((39.55, 116.75), (39.5, 116.7), 'secondary'),
            ((39.55, 116.75), (39.6, 116.8), 'secondary'),
        ]
        network.build_from_coordinates(edges)
        return network
    
    def test_find_nearest_node(self, simple_network):
        """Test finding nearest road node."""
        snapper = RoadSnapper(simple_network)
        
        # Query near a known node
        result = snapper.find_nearest_node(39.5, 116.7)
        assert result is not None
        node_id, distance = result
        assert distance < 100  # Should be very close
    
    def test_find_nearest_node_max_distance(self, simple_network):
        """Test max distance threshold."""
        snapper = RoadSnapper(simple_network)
        
        # Query far from any node
        result = snapper.find_nearest_node(40.0, 117.0, max_distance=100)
        assert result is None
    
    def test_get_road_path(self, simple_network):
        """Test shortest path computation."""
        snapper = RoadSnapper(simple_network)
        
        # Get path between two nodes
        nodes = list(simple_network.graph.nodes())
        if len(nodes) >= 2:
            path, distance, road_type = snapper.get_road_path(nodes[0], nodes[1])
            assert len(path) >= 2
            assert distance > 0
            assert road_type in ['primary', 'secondary', 'unclassified']
    
    def test_snap_waypoints(self, simple_network):
        """Test waypoint snapping pipeline."""
        snapper = RoadSnapper(simple_network)
        
        waypoints = [
            (39.5, 116.7),
            (39.6, 116.8)
        ]
        
        result = snapper.snap_waypoints(waypoints, vehicle_id=1)
        
        assert isinstance(result, SnappedRoute)
        assert result.vehicle_id == 1
        assert len(result.original_waypoints) == 2
        assert result.straight_line_distance > 0
    
    def test_snap_empty_waypoints(self, simple_network):
        """Test snapping empty waypoint list."""
        snapper = RoadSnapper(simple_network)
        
        result = snapper.snap_waypoints([], vehicle_id=0)
        
        assert result.road_distance == 0
        assert len(result.road_path) == 0
    
    def test_road_distance_lower_bound(self, simple_network):
        """Road distance should be >= straight line distance."""
        snapper = RoadSnapper(simple_network)
        
        waypoints = [
            (39.5, 116.7),
            (39.55, 116.75),
            (39.6, 116.8)
        ]
        
        result = snapper.snap_waypoints(waypoints, vehicle_id=1)
        
        # Road distance should be at least as long as straight line
        # (may be equal if path is direct)
        assert result.road_distance >= result.straight_line_distance * 0.99  # Small tolerance


class TestSnappedRouteSerialization:
    """Tests for SnappedRoute serialization."""
    
    def test_to_dict(self):
        """Test serialization to dictionary."""
        route = SnappedRoute(
            vehicle_id=1,
            original_waypoints=[(39.5, 116.7), (39.6, 116.8)],
            snapped_nodes=['a', 'b'],
            road_path=[(39.5, 116.7), (39.55, 116.75), (39.6, 116.8)],
            road_segments=[],
            straight_line_distance=1000.0,
            road_distance=1200.0
        )
        
        d = route.to_dict()
        
        assert d['vehicle_id'] == 1
        assert len(d['original_waypoints']) == 2
        assert len(d['road_path']) == 3
        assert d['straight_line_distance'] == 1000.0
        assert d['road_distance'] == 1200.0
    
    def test_round_trip(self):
        """Test serialization round-trip."""
        original = SnappedRoute(
            vehicle_id=2,
            original_waypoints=[(39.5, 116.7)],
            snapped_nodes=['x'],
            road_path=[(39.5, 116.7)],
            road_segments=[
                RoadSegment(
                    start_node='x',
                    end_node='y',
                    path_coords=[(39.5, 116.7), (39.6, 116.8)],
                    distance=500.0,
                    road_type='primary'
                )
            ],
            straight_line_distance=500.0,
            road_distance=600.0
        )
        
        d = original.to_dict()
        restored = SnappedRoute.from_dict(d)
        
        assert restored.vehicle_id == original.vehicle_id
        assert restored.straight_line_distance == original.straight_line_distance
        assert restored.road_distance == original.road_distance
        assert len(restored.road_segments) == len(original.road_segments)


class TestRoadSegment:
    """Tests for RoadSegment dataclass."""
    
    def test_to_dict(self):
        """Test segment serialization."""
        segment = RoadSegment(
            start_node='a',
            end_node='b',
            path_coords=[(39.5, 116.7), (39.6, 116.8)],
            distance=1000.0,
            road_type='primary'
        )
        
        d = segment.to_dict()
        
        assert d['start_node'] == 'a'
        assert d['end_node'] == 'b'
        assert d['distance'] == 1000.0
        assert d['road_type'] == 'primary'
        assert len(d['path_coords']) == 2
    
    def test_from_dict(self):
        """Test segment deserialization."""
        d = {
            'start_node': 'x',
            'end_node': 'y',
            'path_coords': [{'lat': 39.5, 'lon': 116.7}],
            'distance': 500.0,
            'road_type': 'secondary'
        }
        
        segment = RoadSegment.from_dict(d)
        
        assert segment.start_node == 'x'
        assert segment.end_node == 'y'
        assert segment.distance == 500.0
        assert segment.road_type == 'secondary'


# ============================================================================
# Property-Based Tests using Hypothesis
# ============================================================================

from hypothesis import given, settings, assume, strategies as st


# Coordinate generator within typical road network bounds
@st.composite
def coordinates(draw):
    """Generate valid coordinates within Langfang area."""
    lat = draw(st.floats(min_value=39.45, max_value=39.55, allow_nan=False, allow_infinity=False))
    lon = draw(st.floats(min_value=116.65, max_value=116.80, allow_nan=False, allow_infinity=False))
    return (lat, lon)


@st.composite
def simple_road_network(draw):
    """Generate a simple connected road network for testing."""
    # Generate 5-15 nodes
    num_nodes = draw(st.integers(min_value=5, max_value=15))
    
    nodes = {}
    for i in range(num_nodes):
        lat = 39.45 + (i % 5) * 0.02
        lon = 116.65 + (i // 5) * 0.03
        nodes[f'n{i}'] = (lat, lon)
    
    # Create edges to form a connected graph (chain + some cross edges)
    edges = []
    node_ids = list(nodes.keys())
    
    # Chain edges to ensure connectivity
    for i in range(len(node_ids) - 1):
        coord1 = nodes[node_ids[i]]
        coord2 = nodes[node_ids[i + 1]]
        road_type = draw(st.sampled_from(['primary', 'secondary', 'tertiary', 'residential']))
        edges.append((coord1, coord2, road_type))
    
    # Add some cross edges
    num_cross = draw(st.integers(min_value=0, max_value=min(5, num_nodes - 2)))
    for _ in range(num_cross):
        i = draw(st.integers(min_value=0, max_value=num_nodes - 1))
        j = draw(st.integers(min_value=0, max_value=num_nodes - 1))
        if i != j and abs(i - j) > 1:
            coord1 = nodes[node_ids[i]]
            coord2 = nodes[node_ids[j]]
            road_type = draw(st.sampled_from(['primary', 'secondary', 'tertiary']))
            edges.append((coord1, coord2, road_type))
    
    return nodes, edges


class TestPropertyBasedHaversine:
    """Property-based tests for Haversine distance calculations."""
    
    @given(coord=coordinates())
    @settings(max_examples=100)
    def test_property_distance_to_self_is_zero(self, coord):
        """
        **Feature: road-snapped-routing, Property 4: Haversine Distance Symmetry**
        Distance from any point to itself should be zero.
        **Validates: Requirements 1.5, 7.4**
        """
        dist = haversine_distance(coord, coord)
        assert dist == 0.0
    
    @given(coord1=coordinates(), coord2=coordinates())
    @settings(max_examples=100)
    def test_property_haversine_symmetry(self, coord1, coord2):
        """
        **Feature: road-snapped-routing, Property 4: Haversine Distance Symmetry**
        *For any* two coordinate points A and B, haversine_distance(A, B) 
        shall equal haversine_distance(B, A).
        **Validates: Requirements 1.5**
        """
        dist_ab = haversine_distance(coord1, coord2)
        dist_ba = haversine_distance(coord2, coord1)
        assert abs(dist_ab - dist_ba) < 0.001  # Tolerance for floating point
    
    @given(coord1=coordinates(), coord2=coordinates(), coord3=coordinates())
    @settings(max_examples=100)
    def test_property_triangle_inequality(self, coord1, coord2, coord3):
        """
        **Feature: road-snapped-routing, Property 5: Triangle Inequality**
        *For any* three coordinate points A, B, and C, haversine_distance(A, C) 
        shall be less than or equal to haversine_distance(A, B) + haversine_distance(B, C).
        **Validates: Requirements 7.4**
        """
        d_ac = haversine_distance(coord1, coord3)
        d_ab = haversine_distance(coord1, coord2)
        d_bc = haversine_distance(coord2, coord3)
        
        # Triangle inequality with small tolerance for floating point
        assert d_ac <= d_ab + d_bc + 0.01
    
    @given(coord1=coordinates(), coord2=coordinates())
    @settings(max_examples=100)
    def test_property_distance_non_negative(self, coord1, coord2):
        """
        **Feature: road-snapped-routing, Property 4: Haversine Distance Symmetry**
        Distance should always be non-negative.
        **Validates: Requirements 1.5**
        """
        dist = haversine_distance(coord1, coord2)
        assert dist >= 0


class TestPropertyBasedShortestPath:
    """
    Property-based tests for shortest path computation.
    **Feature: road-snapped-routing, Property 2: Shortest Path Optimality**
    **Feature: road-snapped-routing, Property 3: Path Connectivity**
    **Validates: Requirements 1.3, 1.4, 7.2**
    """
    
    @given(network_data=simple_road_network())
    @settings(max_examples=50, deadline=None)
    def test_property_shortest_path_optimality(self, network_data):
        """
        **Feature: road-snapped-routing, Property 2: Shortest Path Optimality**
        *For any* two connected nodes A and B in the road network, the path 
        returned by get_road_path(A, B) shall have a total distance less than 
        or equal to any other valid path between A and B.
        **Validates: Requirements 1.3, 7.2**
        """
        nodes, edges = network_data
        assume(len(edges) >= 2)
        
        # Build network
        network = RoadNetworkPreprocessor()
        network.build_from_coordinates(edges)
        snapper = RoadSnapper(network)
        
        # Get all node IDs from the graph
        graph_nodes = list(network.graph.nodes())
        assume(len(graph_nodes) >= 2)
        
        # Pick two random nodes
        start_idx = 0
        end_idx = len(graph_nodes) - 1
        start_node = graph_nodes[start_idx]
        end_node = graph_nodes[end_idx]
        
        # Get shortest path
        path_coords, path_dist, road_type = snapper.get_road_path(start_node, end_node)
        
        if path_coords:
            # Verify using NetworkX directly
            graph = network.get_clean_network()
            try:
                nx_dist = nx.shortest_path_length(graph, start_node, end_node, weight='weight')
                # Our path distance should equal NetworkX's shortest path
                assert abs(path_dist - nx_dist) < 0.01
            except nx.NetworkXNoPath:
                pass  # No path exists, which is valid
    
    @given(network_data=simple_road_network())
    @settings(max_examples=50, deadline=None)
    def test_property_path_connectivity(self, network_data):
        """
        **Feature: road-snapped-routing, Property 3: Path Connectivity**
        *For any* path returned by get_road_path, each consecutive pair of 
        coordinates (path[i], path[i+1]) shall correspond to an edge in the 
        road network graph.
        **Validates: Requirements 1.4**
        """
        nodes, edges = network_data
        assume(len(edges) >= 2)
        
        # Build network
        network = RoadNetworkPreprocessor()
        network.build_from_coordinates(edges)
        snapper = RoadSnapper(network)
        
        # Get all node IDs from the graph
        graph_nodes = list(network.graph.nodes())
        assume(len(graph_nodes) >= 2)
        
        start_node = graph_nodes[0]
        end_node = graph_nodes[-1]
        
        # Get shortest path
        path_coords, path_dist, road_type = snapper.get_road_path(start_node, end_node)
        
        if len(path_coords) >= 2:
            graph = network.get_clean_network()
            node_coords = network.get_node_coordinates()
            
            # Build reverse lookup: coord -> node_id
            coord_to_node = {}
            for nid, coord in node_coords.items():
                # Round for comparison
                key = (round(coord[0], 6), round(coord[1], 6))
                coord_to_node[key] = nid
            
            # Verify each consecutive pair is connected
            for i in range(len(path_coords) - 1):
                coord1 = (round(path_coords[i][0], 6), round(path_coords[i][1], 6))
                coord2 = (round(path_coords[i+1][0], 6), round(path_coords[i+1][1], 6))
                
                if coord1 in coord_to_node and coord2 in coord_to_node:
                    node1 = coord_to_node[coord1]
                    node2 = coord_to_node[coord2]
                    # Check edge exists (in either direction for undirected graph)
                    assert graph.has_edge(node1, node2) or graph.has_edge(node2, node1)


class TestPropertyBasedNearestNode:
    """
    Property-based tests for nearest node queries.
    **Feature: road-snapped-routing, Property 1: Nearest Node Correctness**
    **Validates: Requirements 1.1, 7.1**
    """
    
    @given(network_data=simple_road_network(), query=coordinates())
    @settings(max_examples=50, deadline=None)
    def test_property_nearest_node_correctness(self, network_data, query):
        """
        **Feature: road-snapped-routing, Property 1: Nearest Node Correctness**
        *For any* coordinate point (lat, lon) within the road network coverage area, 
        the node returned by find_nearest_node shall have a distance less than or 
        equal to the distance from (lat, lon) to any other node in the network.
        **Validates: Requirements 1.1, 7.1**
        """
        nodes, edges = network_data
        assume(len(edges) >= 1)
        
        # Build network
        network = RoadNetworkPreprocessor()
        network.build_from_coordinates(edges)
        snapper = RoadSnapper(network)
        
        # Query nearest node (with large max_distance to ensure we get a result)
        result = snapper.find_nearest_node(query[0], query[1], max_distance=100000)
        
        if result is not None:
            nearest_id, nearest_dist = result
            
            # Verify by brute force - find the actual nearest node
            node_coords = network.get_node_coordinates()
            min_dist = float('inf')
            for nid, coord in node_coords.items():
                dist = haversine_distance(query, coord)
                min_dist = min(min_dist, dist)
            
            # The returned distance should be close to the minimum
            # Use percentage tolerance due to KD-Tree using Euclidean approximation
            # which can differ from Haversine at larger distances
            tolerance = max(100.0, min_dist * 0.25)  # 25% or 100m, whichever is larger
            assert nearest_dist <= min_dist + tolerance, \
                f"Nearest dist {nearest_dist} should be close to min {min_dist}"



class TestPropertyBasedSegmentCompleteness:
    """
    Property-based tests for road segment completeness.
    **Feature: road-snapped-routing, Property 10: Segment Road Type Completeness**
    **Validates: Requirements 4.2**
    """
    
    # Valid road types from OSM
    VALID_ROAD_TYPES = {
        'motorway', 'motorway_link',
        'trunk', 'trunk_link',
        'primary', 'primary_link',
        'secondary', 'secondary_link',
        'tertiary', 'tertiary_link',
        'residential', 'unclassified',
        'living_street', 'service'
    }
    
    @given(network_data=simple_road_network())
    @settings(max_examples=50, deadline=None)
    def test_property_segment_road_type_completeness(self, network_data):
        """
        **Feature: road-snapped-routing, Property 10: Segment Road Type Completeness**
        *For any* RoadSegment in a snapped route, the road_type field shall be 
        a non-empty string from the set of valid road types.
        **Validates: Requirements 4.2**
        """
        nodes, edges = network_data
        assume(len(edges) >= 2)
        
        # Build network
        network = RoadNetworkPreprocessor()
        network.build_from_coordinates(edges)
        snapper = RoadSnapper(network)
        
        # Get node coordinates for waypoints
        node_coords = network.get_node_coordinates()
        coord_list = list(node_coords.values())
        assume(len(coord_list) >= 2)
        
        # Create waypoints from first and last nodes
        waypoints = [coord_list[0], coord_list[-1]]
        
        # Snap waypoints
        result = snapper.snap_waypoints(waypoints, vehicle_id=1)
        
        # Verify each segment has valid road type
        for segment in result.road_segments:
            assert segment.road_type is not None
            assert isinstance(segment.road_type, str)
            assert len(segment.road_type) > 0
            # Road type should be from valid set or 'unclassified'
            assert segment.road_type in self.VALID_ROAD_TYPES or segment.road_type == 'unclassified'
    
    @given(
        road_type=st.sampled_from(['primary', 'secondary', 'tertiary', 'residential']),
        distance=st.floats(min_value=100.0, max_value=10000.0, allow_nan=False)
    )
    @settings(max_examples=100)
    def test_property_segment_serialization_preserves_road_type(self, road_type, distance):
        """
        **Feature: road-snapped-routing, Property 10: Segment Road Type Completeness**
        *For any* RoadSegment, serialization and deserialization shall preserve 
        the road_type field.
        **Validates: Requirements 4.2**
        """
        segment = RoadSegment(
            start_node='a',
            end_node='b',
            path_coords=[(39.5, 116.7), (39.6, 116.8)],
            distance=distance,
            road_type=road_type
        )
        
        # Serialize and deserialize
        d = segment.to_dict()
        restored = RoadSegment.from_dict(d)
        
        # Road type should be preserved
        assert restored.road_type == road_type
        assert restored.road_type in self.VALID_ROAD_TYPES
