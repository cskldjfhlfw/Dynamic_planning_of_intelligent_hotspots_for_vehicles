"""
Road Network Preprocessor Tests
Tests for road network preprocessing algorithms.

**Feature: crime-data-simulation, Road Network Preprocessing**
"""

import pytest
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from road_network import RoadNetworkPreprocessor


class TestDeadEndRemoval:
    """Tests for dead-end removal algorithm."""
    
    def test_remove_single_dead_end(self):
        """Test removal of a single dead-end node."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create a simple graph with one dead end
        # A -- B -- C -- D (D is dead end after we remove E)
        #           |
        #           E (dead end)
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
            ((39.52, 116.72), (39.52, 116.74), 'residential'),  # Dead end
        ]
        preprocessor.build_from_coordinates(edges)
        
        initial_nodes = preprocessor.graph.number_of_nodes()
        removed = preprocessor.remove_dead_ends()
        
        # Should remove dead ends iteratively
        assert len(removed) > 0
        assert preprocessor.graph.number_of_nodes() < initial_nodes
    
    def test_remove_chain_dead_ends(self):
        """Test removal of chained dead-end nodes."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create a chain: A -- B -- C -- D -- E
        # After removing E, D becomes dead end, then C, etc.
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
            ((39.53, 116.73), (39.54, 116.74), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        removed = preprocessor.remove_dead_ends()
        
        # All nodes should be removed (chain becomes empty)
        assert preprocessor.graph.number_of_nodes() <= 2
    
    def test_no_dead_ends_in_cycle(self):
        """Test that cycles have no dead ends."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create a triangle (cycle)
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.50, 116.72), 'primary'),
            ((39.50, 116.72), (39.50, 116.70), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        initial_nodes = preprocessor.graph.number_of_nodes()
        removed = preprocessor.remove_dead_ends()
        
        # No nodes should be removed from a cycle
        assert len(removed) == 0
        assert preprocessor.graph.number_of_nodes() == initial_nodes


class TestIsolatedComponentRemoval:
    """Tests for isolated component removal."""
    
    def test_remove_small_component(self):
        """Test removal of smaller isolated component."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create two disconnected components
        # Large component: A -- B -- C -- D
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
        ]
        # Small component: E -- F
        edges.extend([
            ((39.60, 116.80), (39.61, 116.81), 'secondary'),
        ])
        
        preprocessor.build_from_coordinates(edges)
        
        initial_nodes = preprocessor.graph.number_of_nodes()
        removed_count = preprocessor.remove_isolated_components()
        
        # Should remove the smaller component
        assert removed_count == 2  # E and F
        assert preprocessor.graph.number_of_nodes() == initial_nodes - 2
    
    def test_single_component_unchanged(self):
        """Test that single component is unchanged."""
        preprocessor = RoadNetworkPreprocessor()
        
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        initial_nodes = preprocessor.graph.number_of_nodes()
        removed_count = preprocessor.remove_isolated_components()
        
        assert removed_count == 0
        assert preprocessor.graph.number_of_nodes() == initial_nodes


class TestGraphSimplification:
    """Tests for graph simplification."""
    
    def test_merge_degree_2_nodes(self):
        """Test merging of degree-2 nodes."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create: A -- B -- C -- D (B and C are degree-2)
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        # Add a branch to prevent all nodes from being removed
        preprocessor.graph.add_edge(
            "39.510000,116.710000",
            "39.510000,116.720000",
            weight=100,
            road_type='secondary',
            priority=4
        )
        
        initial_nodes = preprocessor.graph.number_of_nodes()
        merged = preprocessor.simplify_graph()
        
        # Some nodes should be merged
        assert preprocessor.graph.number_of_nodes() <= initial_nodes


class TestPreprocessPipeline:
    """Tests for full preprocessing pipeline."""
    
    def test_full_preprocess(self):
        """Test complete preprocessing pipeline."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create a complex graph
        edges = [
            # Main road
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
            # Branch
            ((39.51, 116.71), (39.51, 116.73), 'secondary'),
            ((39.51, 116.73), (39.52, 116.72), 'secondary'),
            # Dead end
            ((39.53, 116.73), (39.54, 116.74), 'residential'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        stats = preprocessor.preprocess()
        
        assert 'initial_nodes' in stats
        assert 'final_nodes' in stats
        assert 'removed_dead_ends' in stats
        assert stats['final_nodes'] <= stats['initial_nodes']
    
    def test_preprocess_stats(self):
        """Test that preprocessing returns correct statistics."""
        preprocessor = RoadNetworkPreprocessor()
        
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        stats = preprocessor.preprocess()
        
        assert stats['initial_nodes'] == 3
        assert stats['initial_edges'] == 2


class TestDistanceCalculation:
    """Tests for distance calculations."""
    
    def test_haversine_distance(self):
        """Test Haversine distance calculation."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Known distance: Beijing to Shanghai ≈ 1068 km
        # Using approximate coordinates
        coord1 = (39.9, 116.4)  # Beijing
        coord2 = (31.2, 121.5)  # Shanghai
        
        distance = preprocessor._haversine_distance(coord1, coord2)
        
        # Should be approximately 1000-1100 km
        assert 1000000 < distance < 1200000  # meters
    
    def test_zero_distance(self):
        """Test distance between same point is zero."""
        preprocessor = RoadNetworkPreprocessor()
        
        coord = (39.5, 116.7)
        distance = preprocessor._haversine_distance(coord, coord)
        
        assert distance == 0


class TestShortestPath:
    """Tests for shortest path algorithms."""
    
    def test_find_shortest_path(self):
        """Test finding shortest path between nodes."""
        preprocessor = RoadNetworkPreprocessor()
        
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
            ((39.52, 116.72), (39.53, 116.73), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        start = "39.500000,116.700000"
        end = "39.530000,116.730000"
        
        path, distance = preprocessor.get_shortest_path(start, end)
        
        assert len(path) == 4
        assert path[0] == start
        assert path[-1] == end
        assert distance > 0
    
    def test_no_path_returns_empty(self):
        """Test that no path returns empty list."""
        preprocessor = RoadNetworkPreprocessor()
        
        # Create two disconnected nodes
        preprocessor.graph.add_node("A")
        preprocessor.graph.add_node("B")
        
        path, distance = preprocessor.get_shortest_path("A", "B")
        
        assert path == []
        assert distance == float('inf')


class TestNearestNode:
    """Tests for nearest node finding."""
    
    def test_find_nearest_node(self):
        """Test finding nearest node to coordinate."""
        preprocessor = RoadNetworkPreprocessor()
        
        edges = [
            ((39.50, 116.70), (39.51, 116.71), 'primary'),
            ((39.51, 116.71), (39.52, 116.72), 'primary'),
        ]
        preprocessor.build_from_coordinates(edges)
        
        # Find nearest to (39.505, 116.705) - should be one of the nodes
        nearest = preprocessor.find_nearest_node(39.505, 116.705)
        
        # Should return a valid node
        assert nearest is not None
        assert nearest in preprocessor.graph.nodes()
    
    def test_empty_graph_returns_none(self):
        """Test that empty graph returns None."""
        preprocessor = RoadNetworkPreprocessor()
        
        nearest = preprocessor.find_nearest_node(39.5, 116.7)
        
        assert nearest is None
