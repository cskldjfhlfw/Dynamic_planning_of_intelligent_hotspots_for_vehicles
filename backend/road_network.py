"""
Road Network Preprocessor Module
Handles road network preprocessing for patrol route optimization.

This module provides functionality to:
1. Build road network graph from OSM data
2. Remove dead-ends (degree=1 nodes)
3. Remove isolated components (keep only largest connected component)
4. Simplify graph by merging degree-2 nodes
5. Filter to keep only main roads (primary, secondary, tertiary)
"""

import math
from typing import Dict, List, Set, Tuple, Optional, Any
import networkx as nx


class RoadNetworkPreprocessor:
    """
    Preprocessor for road network data.
    
    Cleans and simplifies road network graphs for efficient
    patrol route optimization.
    """
    
    # Road types to keep (main roads only)
    MAIN_ROAD_TYPES = {
        'motorway', 'motorway_link',
        'trunk', 'trunk_link',
        'primary', 'primary_link',
        'secondary', 'secondary_link',
        'tertiary', 'tertiary_link',
        'residential',
        'unclassified'
    }
    
    # Road type priorities (higher = more important)
    ROAD_PRIORITIES = {
        'motorway': 10,
        'motorway_link': 9,
        'trunk': 8,
        'trunk_link': 7,
        'primary': 6,
        'primary_link': 5,
        'secondary': 4,
        'secondary_link': 3,
        'tertiary': 2,
        'tertiary_link': 1,
        'residential': 0,
        'unclassified': 0
    }
    
    # Earth radius in meters
    EARTH_RADIUS = 6371000
    
    def __init__(self, osm_roads: Optional[List[Dict]] = None):
        """
        Initialize preprocessor with optional OSM road data.
        
        Args:
            osm_roads: List of road dictionaries from OSM parser
                      Each road should have 'nodes' and 'tags' keys
        """
        self.graph = nx.Graph()
        self.node_coords: Dict[str, Tuple[float, float]] = {}
        self.removed_dead_ends: Set[str] = set()
        self.removed_isolated: Set[str] = set()
        
        if osm_roads:
            self._build_graph(osm_roads)
    
    def _build_graph(self, roads: List[Dict]) -> None:
        """
        Build road network graph from OSM road data.
        
        Args:
            roads: List of road dictionaries with 'nodes' and 'tags'
        """
        for road in roads:
            nodes = road.get('nodes', [])
            tags = road.get('tags', {})
            road_type = tags.get('highway', 'unclassified')
            
            # Filter to main roads only
            if road_type not in self.MAIN_ROAD_TYPES:
                continue
            
            # Add nodes and edges
            for i in range(len(nodes) - 1):
                node1 = nodes[i]
                node2 = nodes[i + 1]
                
                # Store node coordinates
                if isinstance(node1, dict):
                    node1_id = str(node1.get('id', i))
                    self.node_coords[node1_id] = (
                        node1.get('lat', 0),
                        node1.get('lon', 0)
                    )
                else:
                    node1_id = str(node1)
                
                if isinstance(node2, dict):
                    node2_id = str(node2.get('id', i + 1))
                    self.node_coords[node2_id] = (
                        node2.get('lat', 0),
                        node2.get('lon', 0)
                    )
                else:
                    node2_id = str(node2)
                
                # Calculate edge weight (distance)
                if node1_id in self.node_coords and node2_id in self.node_coords:
                    distance = self._haversine_distance(
                        self.node_coords[node1_id],
                        self.node_coords[node2_id]
                    )
                else:
                    distance = 1.0
                
                # Add edge with attributes
                self.graph.add_edge(
                    node1_id,
                    node2_id,
                    weight=distance,
                    road_type=road_type,
                    priority=self.ROAD_PRIORITIES.get(road_type, 0)
                )

    def build_from_coordinates(
        self,
        edges: List[Tuple[Tuple[float, float], Tuple[float, float], str]]
    ) -> None:
        """
        Build graph from coordinate pairs.
        
        Args:
            edges: List of ((lat1, lon1), (lat2, lon2), road_type) tuples
        """
        for i, (coord1, coord2, road_type) in enumerate(edges):
            node1_id = f"{coord1[0]:.6f},{coord1[1]:.6f}"
            node2_id = f"{coord2[0]:.6f},{coord2[1]:.6f}"
            
            self.node_coords[node1_id] = coord1
            self.node_coords[node2_id] = coord2
            
            distance = self._haversine_distance(coord1, coord2)
            
            self.graph.add_edge(
                node1_id,
                node2_id,
                weight=distance,
                road_type=road_type,
                priority=self.ROAD_PRIORITIES.get(road_type, 0)
            )
    
    def _haversine_distance(
        self,
        coord1: Tuple[float, float],
        coord2: Tuple[float, float]
    ) -> float:
        """
        Calculate distance between two coordinates using Haversine formula.
        
        Args:
            coord1: (lat, lon) tuple
            coord2: (lat, lon) tuple
            
        Returns:
            Distance in meters
        """
        lat1, lon1 = math.radians(coord1[0]), math.radians(coord1[1])
        lat2, lon2 = math.radians(coord2[0]), math.radians(coord2[1])
        
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        
        a = (math.sin(dlat / 2) ** 2 +
             math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2)
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        
        return self.EARTH_RADIUS * c
    
    def remove_dead_ends(self) -> Set[str]:
        """
        Remove all dead-end roads (nodes with degree=1).
        
        Iteratively removes degree-1 nodes until no more exist.
        This eliminates cul-de-sacs and dead-end streets that
        would cause patrol vehicles to backtrack.
        
        Returns:
            Set of removed node IDs
        """
        removed = set()
        changed = True
        
        while changed:
            changed = False
            # Find all degree-1 nodes (dead ends)
            dead_ends = [
                n for n in self.graph.nodes()
                if self.graph.degree(n) == 1
            ]
            
            for node in dead_ends:
                self.graph.remove_node(node)
                removed.add(node)
                changed = True
        
        self.removed_dead_ends = removed
        return removed
    
    def remove_isolated_components(self) -> int:
        """
        Remove isolated subgraphs, keeping only the largest connected component.
        
        This ensures the road network is fully connected, preventing
        patrol vehicles from being assigned to unreachable areas.
        
        Returns:
            Number of nodes removed
        """
        if self.graph.number_of_nodes() == 0:
            return 0
        
        components = list(nx.connected_components(self.graph))
        
        if len(components) <= 1:
            return 0
        
        # Find largest component
        largest = max(components, key=len)
        
        # Remove all other components
        nodes_to_remove = set()
        for comp in components:
            if comp != largest:
                nodes_to_remove.update(comp)
        
        self.graph.remove_nodes_from(nodes_to_remove)
        self.removed_isolated = nodes_to_remove
        
        return len(nodes_to_remove)
    
    def simplify_graph(self) -> int:
        """
        Simplify graph by merging consecutive degree-2 nodes.
        
        Nodes with exactly 2 neighbors that form a straight path
        are merged into a single edge, reducing graph complexity
        while preserving topology.
        
        Returns:
            Number of nodes merged
        """
        merged_count = 0
        changed = True
        
        while changed:
            changed = False
            # Find degree-2 nodes
            degree_2_nodes = [
                n for n in self.graph.nodes()
                if self.graph.degree(n) == 2
            ]
            
            for node in degree_2_nodes:
                if node not in self.graph:
                    continue
                
                neighbors = list(self.graph.neighbors(node))
                if len(neighbors) != 2:
                    continue
                
                n1, n2 = neighbors
                
                # Get edge attributes
                edge1 = self.graph.edges[node, n1]
                edge2 = self.graph.edges[node, n2]
                
                # Combine weights (distances)
                new_weight = edge1.get('weight', 0) + edge2.get('weight', 0)
                
                # Use higher priority road type
                priority1 = edge1.get('priority', 0)
                priority2 = edge2.get('priority', 0)
                if priority1 >= priority2:
                    new_road_type = edge1.get('road_type', 'unclassified')
                    new_priority = priority1
                else:
                    new_road_type = edge2.get('road_type', 'unclassified')
                    new_priority = priority2
                
                # Remove intermediate node and add direct edge
                self.graph.remove_node(node)
                self.graph.add_edge(
                    n1, n2,
                    weight=new_weight,
                    road_type=new_road_type,
                    priority=new_priority
                )
                
                merged_count += 1
                changed = True
                break  # Restart iteration after modification
        
        return merged_count

    def filter_main_roads(self, min_priority: int = 2) -> int:
        """
        Filter to keep only main roads above a priority threshold.
        
        Args:
            min_priority: Minimum road priority to keep
                         (2 = tertiary and above)
        
        Returns:
            Number of edges removed
        """
        edges_to_remove = []
        
        for u, v, data in self.graph.edges(data=True):
            if data.get('priority', 0) < min_priority:
                edges_to_remove.append((u, v))
        
        for u, v in edges_to_remove:
            self.graph.remove_edge(u, v)
        
        # Remove isolated nodes after edge removal
        isolated = [n for n in self.graph.nodes() if self.graph.degree(n) == 0]
        self.graph.remove_nodes_from(isolated)
        
        return len(edges_to_remove)
    
    def preprocess(self, min_priority: int = 0) -> Dict[str, Any]:
        """
        Run full preprocessing pipeline.
        
        Steps:
        1. Filter to main roads (optional)
        2. Remove dead ends
        3. Remove isolated components
        4. Simplify graph
        
        Args:
            min_priority: Minimum road priority to keep (0 = all main roads)
        
        Returns:
            Dictionary with preprocessing statistics
        """
        stats = {
            'initial_nodes': self.graph.number_of_nodes(),
            'initial_edges': self.graph.number_of_edges()
        }
        
        # Step 1: Filter main roads
        if min_priority > 0:
            stats['filtered_edges'] = self.filter_main_roads(min_priority)
        
        # Step 2: Remove dead ends
        dead_ends = self.remove_dead_ends()
        stats['removed_dead_ends'] = len(dead_ends)
        
        # Step 3: Remove isolated components
        stats['removed_isolated'] = self.remove_isolated_components()
        
        # Step 4: Simplify graph
        stats['merged_nodes'] = self.simplify_graph()
        
        stats['final_nodes'] = self.graph.number_of_nodes()
        stats['final_edges'] = self.graph.number_of_edges()
        
        return stats
    
    def get_clean_network(self) -> nx.Graph:
        """
        Get the preprocessed road network graph.
        
        Returns:
            NetworkX Graph with cleaned road network
        """
        return self.graph
    
    def get_adjacency_list(self) -> Dict[str, List[Tuple[str, float]]]:
        """
        Get adjacency list representation for route planning.
        
        Returns:
            Dictionary mapping node IDs to list of (neighbor_id, distance) tuples
        """
        adj_list = {}
        
        for node in self.graph.nodes():
            neighbors = []
            for neighbor in self.graph.neighbors(node):
                edge_data = self.graph.edges[node, neighbor]
                distance = edge_data.get('weight', 1.0)
                neighbors.append((neighbor, distance))
            adj_list[node] = neighbors
        
        return adj_list
    
    def get_node_coordinates(self) -> Dict[str, Tuple[float, float]]:
        """
        Get coordinates for all nodes in the graph.
        
        Returns:
            Dictionary mapping node IDs to (lat, lon) tuples
        """
        return {
            node: self.node_coords.get(node, (0, 0))
            for node in self.graph.nodes()
        }
    
    def find_nearest_node(self, lat: float, lon: float) -> Optional[str]:
        """
        Find the nearest node to a given coordinate.
        
        Args:
            lat: Latitude
            lon: Longitude
            
        Returns:
            Node ID of nearest node, or None if graph is empty
        """
        if self.graph.number_of_nodes() == 0:
            return None
        
        min_dist = float('inf')
        nearest = None
        
        for node_id, coords in self.node_coords.items():
            if node_id not in self.graph:
                continue
            dist = self._haversine_distance((lat, lon), coords)
            if dist < min_dist:
                min_dist = dist
                nearest = node_id
        
        return nearest
    
    def get_shortest_path(
        self,
        start: str,
        end: str
    ) -> Tuple[List[str], float]:
        """
        Find shortest path between two nodes.
        
        Args:
            start: Start node ID
            end: End node ID
            
        Returns:
            Tuple of (path as list of node IDs, total distance)
        """
        try:
            path = nx.shortest_path(
                self.graph, start, end, weight='weight'
            )
            distance = nx.shortest_path_length(
                self.graph, start, end, weight='weight'
            )
            return path, distance
        except nx.NetworkXNoPath:
            return [], float('inf')
    
    def get_all_pairs_shortest_paths(
        self,
        nodes: Optional[List[str]] = None
    ) -> Dict[str, Dict[str, float]]:
        """
        Compute shortest path distances between all pairs of nodes.
        
        Args:
            nodes: Optional list of specific nodes to compute for
                  If None, computes for all nodes
        
        Returns:
            Nested dictionary: distances[from_node][to_node] = distance
        """
        if nodes is None:
            nodes = list(self.graph.nodes())
        
        distances = {}
        for node in nodes:
            if node in self.graph:
                distances[node] = nx.single_source_dijkstra_path_length(
                    self.graph, node, weight='weight'
                )
        
        return distances
    
    def to_dict(self) -> Dict[str, Any]:
        """
        Serialize graph to dictionary format.
        
        Returns:
            Dictionary representation of the road network
        """
        return {
            'nodes': [
                {
                    'id': node,
                    'lat': self.node_coords.get(node, (0, 0))[0],
                    'lon': self.node_coords.get(node, (0, 0))[1]
                }
                for node in self.graph.nodes()
            ],
            'edges': [
                {
                    'from': u,
                    'to': v,
                    'weight': data.get('weight', 1.0),
                    'road_type': data.get('road_type', 'unclassified')
                }
                for u, v, data in self.graph.edges(data=True)
            ]
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> 'RoadNetworkPreprocessor':
        """
        Create preprocessor from dictionary representation.
        
        Args:
            data: Dictionary with 'nodes' and 'edges' keys
            
        Returns:
            RoadNetworkPreprocessor instance
        """
        preprocessor = cls()
        
        # Add nodes with coordinates
        for node_data in data.get('nodes', []):
            node_id = node_data['id']
            preprocessor.node_coords[node_id] = (
                node_data['lat'],
                node_data['lon']
            )
        
        # Add edges
        for edge_data in data.get('edges', []):
            preprocessor.graph.add_edge(
                edge_data['from'],
                edge_data['to'],
                weight=edge_data.get('weight', 1.0),
                road_type=edge_data.get('road_type', 'unclassified'),
                priority=cls.ROAD_PRIORITIES.get(
                    edge_data.get('road_type', 'unclassified'), 0
                )
            )
        
        return preprocessor
