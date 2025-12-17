"""
OSM Parser Module for Backend
Parses OpenStreetMap XML data and extracts road network for route planning.
"""

import xml.etree.ElementTree as ET
from typing import Dict, List, Tuple, Optional, Any
import os


class OSMParser:
    """
    Parser for OpenStreetMap XML data.
    
    Extracts nodes and ways to build a road network graph.
    """
    
    # Road types to include in the network
    ROAD_TYPES = {
        'motorway', 'motorway_link',
        'trunk', 'trunk_link',
        'primary', 'primary_link',
        'secondary', 'secondary_link',
        'tertiary', 'tertiary_link',
        'residential', 'unclassified',
        'living_street', 'service'
    }
    
    def __init__(self):
        """Initialize parser."""
        self.nodes: Dict[str, Tuple[float, float]] = {}
        self.roads: List[Dict[str, Any]] = []
        self.bounds: Optional[Dict[str, float]] = None
    
    def parse_file(self, filepath: str) -> Dict[str, Any]:
        """
        Parse OSM XML file.
        
        Args:
            filepath: Path to OSM XML file
            
        Returns:
            Dictionary with parsed data
        """
        if not os.path.exists(filepath):
            raise FileNotFoundError(f"OSM file not found: {filepath}")
        
        tree = ET.parse(filepath)
        root = tree.getroot()
        
        return self._parse_root(root)
    
    def parse_string(self, xml_string: str) -> Dict[str, Any]:
        """
        Parse OSM XML string.
        
        Args:
            xml_string: OSM XML content as string
            
        Returns:
            Dictionary with parsed data
        """
        root = ET.fromstring(xml_string)
        return self._parse_root(root)
    
    def _parse_root(self, root: ET.Element) -> Dict[str, Any]:
        """
        Parse OSM XML root element.
        
        Args:
            root: XML root element
            
        Returns:
            Dictionary with parsed data
        """
        self.nodes.clear()
        self.roads.clear()
        self.bounds = None
        
        # Parse bounds
        bounds_el = root.find('bounds')
        if bounds_el is not None:
            self.bounds = {
                'min_lat': float(bounds_el.get('minlat', 0)),
                'max_lat': float(bounds_el.get('maxlat', 0)),
                'min_lon': float(bounds_el.get('minlon', 0)),
                'max_lon': float(bounds_el.get('maxlon', 0))
            }
        
        # Parse all nodes
        for node_el in root.findall('node'):
            node_id = node_el.get('id')
            lat = float(node_el.get('lat', 0))
            lon = float(node_el.get('lon', 0))
            self.nodes[node_id] = (lat, lon)
        
        # Parse all ways and extract roads
        for way_el in root.findall('way'):
            way = self._parse_way(way_el)
            if way and way.get('is_road'):
                self.roads.append(way)
        
        return {
            'bounds': self.bounds,
            'nodes': self.nodes,
            'roads': self.roads,
            'node_count': len(self.nodes),
            'road_count': len(self.roads)
        }
    
    def _parse_way(self, way_el: ET.Element) -> Optional[Dict[str, Any]]:
        """
        Parse a way element.
        
        Args:
            way_el: XML way element
            
        Returns:
            Way dictionary or None if not a road
        """
        way_id = way_el.get('id')
        
        # Get node references
        node_refs = []
        for nd_el in way_el.findall('nd'):
            ref = nd_el.get('ref')
            if ref:
                node_refs.append(ref)
        
        # Get tags
        tags = {}
        for tag_el in way_el.findall('tag'):
            k = tag_el.get('k')
            v = tag_el.get('v')
            if k and v:
                tags[k] = v
        
        # Check if it's a road
        highway = tags.get('highway')
        is_road = highway in self.ROAD_TYPES
        
        if not is_road:
            return None
        
        # Build coordinates list
        coordinates = []
        for ref in node_refs:
            if ref in self.nodes:
                coordinates.append(self.nodes[ref])
        
        if len(coordinates) < 2:
            return None
        
        return {
            'id': way_id,
            'node_refs': node_refs,
            'coordinates': coordinates,
            'tags': tags,
            'highway': highway,
            'name': tags.get('name') or tags.get('name:zh'),
            'is_road': True
        }
    
    def get_road_edges(self) -> List[Tuple[Tuple[float, float], Tuple[float, float], str]]:
        """
        Get road edges for building road network graph.
        
        Returns:
            List of ((lat1, lon1), (lat2, lon2), road_type) tuples
        """
        edges = []
        
        for road in self.roads:
            coords = road['coordinates']
            road_type = road['highway']
            
            # Create edges between consecutive nodes
            for i in range(len(coords) - 1):
                edges.append((coords[i], coords[i + 1], road_type))
        
        return edges
    
    def get_road_network_data(self) -> Dict[str, Any]:
        """
        Get data formatted for RoadNetworkPreprocessor.
        
        Returns:
            Dictionary with nodes and edges for road network
        """
        # Build unique node set from roads
        node_coords = {}
        edges = []
        
        for road in self.roads:
            coords = road['coordinates']
            road_type = road['highway']
            
            for i, coord in enumerate(coords):
                node_id = f"{coord[0]:.6f},{coord[1]:.6f}"
                node_coords[node_id] = coord
                
                if i > 0:
                    prev_coord = coords[i - 1]
                    prev_id = f"{prev_coord[0]:.6f},{prev_coord[1]:.6f}"
                    edges.append({
                        'from': prev_id,
                        'to': node_id,
                        'road_type': road_type
                    })
        
        return {
            'nodes': [
                {'id': nid, 'lat': coord[0], 'lon': coord[1]}
                for nid, coord in node_coords.items()
            ],
            'edges': edges
        }


def load_osm_road_network(osm_path: str):
    """
    Load OSM file and create RoadNetworkPreprocessor.
    
    Args:
        osm_path: Path to OSM XML file
        
    Returns:
        RoadNetworkPreprocessor instance with loaded road network
    """
    from road_network import RoadNetworkPreprocessor
    
    parser = OSMParser()
    parser.parse_file(osm_path)
    
    # Get edges for road network
    edges = parser.get_road_edges()
    
    # Create and build road network
    network = RoadNetworkPreprocessor()
    network.build_from_coordinates(edges)
    
    return network


# Singleton for caching loaded road network
_cached_road_network = None
_cached_osm_path = None


def get_road_network(osm_path: str = None):
    """
    Get road network, using cache if available.
    
    Args:
        osm_path: Path to OSM file (optional, uses default if not provided)
        
    Returns:
        RoadNetworkPreprocessor instance
    """
    global _cached_road_network, _cached_osm_path
    
    if osm_path is None:
        # Try default paths relative to different working directories
        default_paths = [
            'GISDATA/OSM/map.osm',
            '../GISDATA/OSM/map.osm',
            '../../GISDATA/OSM/map.osm'
        ]
        
        # Also try from the module's directory
        module_dir = os.path.dirname(os.path.abspath(__file__))
        workspace_root = os.path.dirname(module_dir)
        default_paths.append(os.path.join(workspace_root, 'GISDATA/OSM/map.osm'))
        
        for path in default_paths:
            if os.path.exists(path):
                osm_path = path
                break
    
    if osm_path is None or not os.path.exists(osm_path):
        return None
    
    # Return cached if same path
    if _cached_road_network is not None and _cached_osm_path == osm_path:
        return _cached_road_network
    
    # Load and cache
    try:
        _cached_road_network = load_osm_road_network(osm_path)
        _cached_osm_path = osm_path
        print(f"Loaded OSM road network from {osm_path}: {_cached_road_network.graph.number_of_nodes()} nodes, {_cached_road_network.graph.number_of_edges()} edges")
        return _cached_road_network
    except Exception as e:
        print(f"Error loading OSM road network: {e}")
        return None
