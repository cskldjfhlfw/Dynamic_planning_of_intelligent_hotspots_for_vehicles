"""
Road Snapper Module
Provides road network snapping and path planning functionality.

This module implements:
1. Spatial indexing using KD-Tree for O(log n) nearest neighbor queries
2. Road snapping to map arbitrary coordinates to road network nodes
3. Shortest path computation using Dijkstra's algorithm
4. Route snapping pipeline to convert waypoint sequences to road-following paths

KD-Tree Complexity:
    - Build: O(n log n)
    - Query: O(log n) average case
"""

from dataclasses import dataclass, field
from typing import List, Dict, Tuple, Optional
import numpy as np

try:
    from scipy.spatial import KDTree
    HAS_SCIPY = True
except ImportError:
    HAS_SCIPY = False

import networkx as nx
from road_network import RoadNetworkPreprocessor
from geo_utils import haversine_distance, calculate_bearing


class SpatialIndex:
    """
    Spatial index using KD-Tree for efficient nearest neighbor queries.
    
    The KD-Tree partitions space recursively, enabling O(log n) average
    case nearest neighbor queries instead of O(n) brute force.
    
    Note: For geographic coordinates, we use a simple Euclidean approximation
    in the KD-Tree and then verify with Haversine distance for accuracy.
    This works well for small areas (city-scale) where Earth curvature
    is negligible.
    """
    
    def __init__(self):
        """Initialize empty spatial index."""
        self._tree: Optional[KDTree] = None
        self._node_ids: List[str] = []
        self._coords: Dict[str, Tuple[float, float]] = {}
        self._built = False
    
    def build(self, nodes: Dict[str, Tuple[float, float]]) -> None:
        """
        Build KD-Tree index from node coordinates.
        
        Args:
            nodes: Dictionary mapping node_id to (lat, lon) coordinates
        """
        if not nodes:
            self._built = False
            return
        
        self._coords = nodes.copy()
        self._node_ids = list(nodes.keys())
        
        # Build coordinate array for KD-Tree
        # Note: We use (lat, lon) order for consistency
        coords_array = np.array([
            [nodes[nid][0], nodes[nid][1]] 
            for nid in self._node_ids
        ])
        
        if HAS_SCIPY:
            self._tree = KDTree(coords_array)
        else:
            # Fallback: store array for brute force search
            self._coords_array = coords_array
        
        self._built = True
    
    def query_nearest(
        self,
        lat: float,
        lon: float,
        k: int = 1
    ) -> List[Tuple[str, float]]:
        """
        Query the k nearest nodes to a given coordinate.
        
        Args:
            lat: Query point latitude
            lon: Query point longitude
            k: Number of nearest neighbors to return
            
        Returns:
            List of (node_id, distance_meters) tuples, sorted by distance
        """
        if not self._built or not self._node_ids:
            return []
        
        query_point = (lat, lon)
        
        if HAS_SCIPY and self._tree is not None:
            # Use KD-Tree for efficient query
            distances, indices = self._tree.query([lat, lon], k=min(k, len(self._node_ids)))
            
            # Handle single result case
            if k == 1:
                indices = [indices]
            
            results = []
            for idx in indices:
                if idx < len(self._node_ids):
                    node_id = self._node_ids[idx]
                    # Calculate actual Haversine distance
                    actual_dist = haversine_distance(query_point, self._coords[node_id])
                    results.append((node_id, actual_dist))
            
            return sorted(results, key=lambda x: x[1])
        else:
            # Brute force fallback
            results = []
            for node_id, coords in self._coords.items():
                dist = haversine_distance(query_point, coords)
                results.append((node_id, dist))
            
            results.sort(key=lambda x: x[1])
            return results[:k]
    
    @property
    def is_built(self) -> bool:
        """Check if the index has been built."""
        return self._built
    
    @property
    def node_count(self) -> int:
        """Get the number of indexed nodes."""
        return len(self._node_ids)


@dataclass
class SnappingError:
    """Information about a failed waypoint snapping."""
    waypoint_index: int
    original_coord: Tuple[float, float]
    reason: str
    nearest_distance: Optional[float] = None
    
    def to_dict(self) -> dict:
        return {
            'waypoint_index': self.waypoint_index,
            'original_coord': {
                'lat': round(self.original_coord[0], 6),
                'lon': round(self.original_coord[1], 6)
            },
            'reason': self.reason,
            'nearest_distance': round(self.nearest_distance, 2) if self.nearest_distance else None
        }


@dataclass
class RoadSegment:
    """A segment of road between two waypoints."""
    start_node: str
    end_node: str
    path_coords: List[Tuple[float, float]]
    distance: float
    road_type: str = 'unclassified'
    
    def to_dict(self) -> dict:
        return {
            'start_node': self.start_node,
            'end_node': self.end_node,
            'path_coords': [
                {'lat': round(c[0], 6), 'lon': round(c[1], 6)}
                for c in self.path_coords
            ],
            'distance': round(self.distance, 2),
            'road_type': self.road_type
        }
    
    @classmethod
    def from_dict(cls, data: dict) -> 'RoadSegment':
        return cls(
            start_node=data['start_node'],
            end_node=data['end_node'],
            path_coords=[(c['lat'], c['lon']) for c in data['path_coords']],
            distance=data['distance'],
            road_type=data.get('road_type', 'unclassified')
        )


@dataclass
class SnappedRoute:
    """A complete route snapped to the road network."""
    vehicle_id: int
    original_waypoints: List[Tuple[float, float]]
    snapped_nodes: List[str]
    road_path: List[Tuple[float, float]]
    road_segments: List[RoadSegment]
    straight_line_distance: float
    road_distance: float
    snapping_errors: List[SnappingError] = field(default_factory=list)
    efficiency_flag: bool = False
    
    def to_dict(self) -> dict:
        return {
            'vehicle_id': self.vehicle_id,
            'original_waypoints': [
                {'lat': round(w[0], 6), 'lon': round(w[1], 6)}
                for w in self.original_waypoints
            ],
            'snapped_nodes': self.snapped_nodes,
            'road_path': [
                {'lat': round(c[0], 6), 'lon': round(c[1], 6)}
                for c in self.road_path
            ],
            'road_segments': [s.to_dict() for s in self.road_segments],
            'straight_line_distance': round(self.straight_line_distance, 2),
            'road_distance': round(self.road_distance, 2),
            'snapping_errors': [e.to_dict() for e in self.snapping_errors],
            'efficiency_flag': self.efficiency_flag
        }
    
    @classmethod
    def from_dict(cls, data: dict) -> 'SnappedRoute':
        return cls(
            vehicle_id=data['vehicle_id'],
            original_waypoints=[(w['lat'], w['lon']) for w in data['original_waypoints']],
            snapped_nodes=data['snapped_nodes'],
            road_path=[(c['lat'], c['lon']) for c in data['road_path']],
            road_segments=[RoadSegment.from_dict(s) for s in data['road_segments']],
            straight_line_distance=data['straight_line_distance'],
            road_distance=data['road_distance'],
            snapping_errors=[],  # Errors not typically deserialized
            efficiency_flag=data.get('efficiency_flag', False)
        )


class RoadSnapper:
    """
    Service for snapping coordinates to road network and computing paths.
    
    This class provides the core functionality for converting arbitrary
    waypoint coordinates to road-following paths by:
    1. Finding the nearest road node to each waypoint
    2. Computing shortest paths between consecutive nodes
    3. Combining path segments into a complete route
    """
    
    # Default maximum distance for snapping (meters)
    DEFAULT_MAX_DISTANCE = 500.0
    
    # Efficiency ratio threshold for flagging
    EFFICIENCY_THRESHOLD = 2.0
    
    def __init__(self, road_network: RoadNetworkPreprocessor):
        """
        Initialize RoadSnapper with a preprocessed road network.
        
        Args:
            road_network: Preprocessed road network with graph and coordinates
        """
        self.road_network = road_network
        self.spatial_index = SpatialIndex()
        self._build_index()
    
    def _build_index(self) -> None:
        """Build spatial index from road network nodes."""
        node_coords = self.road_network.get_node_coordinates()
        self.spatial_index.build(node_coords)
    
    def find_nearest_node(
        self,
        lat: float,
        lon: float,
        max_distance: float = None
    ) -> Optional[Tuple[str, float]]:
        """
        Find the nearest road node to a coordinate.
        
        Args:
            lat: Latitude
            lon: Longitude
            max_distance: Maximum allowed distance (meters), None for no limit
            
        Returns:
            (node_id, distance) tuple, or None if no node within max_distance
        """
        if max_distance is None:
            max_distance = self.DEFAULT_MAX_DISTANCE
        
        results = self.spatial_index.query_nearest(lat, lon, k=1)
        
        if not results:
            return None
        
        node_id, distance = results[0]
        
        if distance > max_distance:
            return None
        
        return (node_id, distance)
    
    def get_road_path(
        self,
        start_node: str,
        end_node: str
    ) -> Tuple[List[Tuple[float, float]], float, str]:
        """
        Get the shortest path between two road nodes.
        
        Uses Dijkstra's algorithm via NetworkX for optimal path finding.
        
        Args:
            start_node: Starting node ID
            end_node: Ending node ID
            
        Returns:
            Tuple of (path_coordinates, total_distance, primary_road_type)
            Returns ([], inf, '') if no path exists
        """
        graph = self.road_network.get_clean_network()
        node_coords = self.road_network.get_node_coordinates()
        
        if start_node not in graph or end_node not in graph:
            return [], float('inf'), ''
        
        try:
            # Get shortest path using Dijkstra
            path_nodes = nx.shortest_path(graph, start_node, end_node, weight='weight')
            path_length = nx.shortest_path_length(graph, start_node, end_node, weight='weight')
            
            # Convert node IDs to coordinates
            path_coords = [node_coords.get(n, (0, 0)) for n in path_nodes]
            
            # Determine primary road type (most common in path)
            road_types = []
            for i in range(len(path_nodes) - 1):
                edge_data = graph.edges[path_nodes[i], path_nodes[i+1]]
                road_types.append(edge_data.get('road_type', 'unclassified'))
            
            primary_type = max(set(road_types), key=road_types.count) if road_types else 'unclassified'
            
            return path_coords, path_length, primary_type
            
        except nx.NetworkXNoPath:
            return [], float('inf'), ''
    
    def snap_waypoints(
        self,
        waypoints: List[Tuple[float, float]],
        vehicle_id: int = 0,
        max_distance: float = None
    ) -> SnappedRoute:
        """
        Snap a sequence of waypoints to the road network.
        
        This is the main entry point for converting arbitrary waypoint
        coordinates to a road-following route.
        
        Args:
            waypoints: List of (lat, lon) waypoint coordinates
            vehicle_id: ID of the vehicle for this route
            max_distance: Maximum snapping distance (meters)
            
        Returns:
            SnappedRoute with complete road path and metadata
        """
        if not waypoints:
            return SnappedRoute(
                vehicle_id=vehicle_id,
                original_waypoints=[],
                snapped_nodes=[],
                road_path=[],
                road_segments=[],
                straight_line_distance=0.0,
                road_distance=0.0
            )
        
        if max_distance is None:
            max_distance = self.DEFAULT_MAX_DISTANCE
        
        # Snap each waypoint to nearest road node
        snapped_nodes = []
        snapping_errors = []
        
        for i, wp in enumerate(waypoints):
            result = self.find_nearest_node(wp[0], wp[1], max_distance)
            
            if result is None:
                # Find nearest anyway for error reporting
                nearest = self.spatial_index.query_nearest(wp[0], wp[1], k=1)
                nearest_dist = nearest[0][1] if nearest else None
                
                snapping_errors.append(SnappingError(
                    waypoint_index=i,
                    original_coord=wp,
                    reason=f"No road node within {max_distance}m",
                    nearest_distance=nearest_dist
                ))
            else:
                snapped_nodes.append(result[0])
        
        # Calculate straight-line distance
        straight_line_dist = 0.0
        for i in range(len(waypoints) - 1):
            straight_line_dist += haversine_distance(waypoints[i], waypoints[i+1])
        
        # Build road path from snapped nodes
        road_path = []
        road_segments = []
        road_distance = 0.0
        
        node_coords = self.road_network.get_node_coordinates()
        
        for i in range(len(snapped_nodes) - 1):
            start_node = snapped_nodes[i]
            end_node = snapped_nodes[i + 1]
            
            if start_node == end_node:
                # Same node, no path needed
                continue
            
            path_coords, path_dist, road_type = self.get_road_path(start_node, end_node)
            
            if path_coords:
                # Add to road path (avoid duplicates at boundaries)
                if road_path and path_coords and road_path[-1] == path_coords[0]:
                    road_path.extend(path_coords[1:])
                else:
                    road_path.extend(path_coords)
                
                road_distance += path_dist
                
                road_segments.append(RoadSegment(
                    start_node=start_node,
                    end_node=end_node,
                    path_coords=path_coords,
                    distance=path_dist,
                    road_type=road_type
                ))
            else:
                # No path found, add error
                snapping_errors.append(SnappingError(
                    waypoint_index=i,
                    original_coord=waypoints[i],
                    reason=f"No path from {start_node} to {end_node}"
                ))
        
        # Handle single node case
        if len(snapped_nodes) == 1 and not road_path:
            coord = node_coords.get(snapped_nodes[0], waypoints[0])
            road_path = [coord]
        
        # Calculate efficiency flag
        efficiency_flag = False
        if straight_line_dist > 0:
            ratio = road_distance / straight_line_dist
            efficiency_flag = ratio > self.EFFICIENCY_THRESHOLD
        
        return SnappedRoute(
            vehicle_id=vehicle_id,
            original_waypoints=waypoints,
            snapped_nodes=snapped_nodes,
            road_path=road_path,
            road_segments=road_segments,
            straight_line_distance=straight_line_dist,
            road_distance=road_distance,
            snapping_errors=snapping_errors,
            efficiency_flag=efficiency_flag
        )
