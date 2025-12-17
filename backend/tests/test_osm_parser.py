"""
Tests for OSM Parser Module
Tests parsing of OpenStreetMap XML data for road network extraction.
"""

import pytest
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from osm_parser import OSMParser, load_osm_road_network, get_road_network


class TestOSMParser:
    """Tests for OSMParser class."""
    
    @pytest.fixture
    def sample_osm_xml(self):
        """Sample OSM XML for testing."""
        return '''<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
  <bounds minlat="39.45" maxlat="39.55" minlon="116.65" maxlon="116.80"/>
  <node id="1" lat="39.50" lon="116.70"/>
  <node id="2" lat="39.51" lon="116.71"/>
  <node id="3" lat="39.52" lon="116.72"/>
  <node id="4" lat="39.50" lon="116.72"/>
  <way id="100">
    <nd ref="1"/>
    <nd ref="2"/>
    <nd ref="3"/>
    <tag k="highway" v="primary"/>
    <tag k="name" v="Test Road"/>
  </way>
  <way id="101">
    <nd ref="1"/>
    <nd ref="4"/>
    <tag k="highway" v="secondary"/>
  </way>
  <way id="102">
    <nd ref="2"/>
    <nd ref="4"/>
    <tag k="building" v="yes"/>
  </way>
</osm>'''
    
    def test_parse_string(self, sample_osm_xml):
        """Test parsing OSM XML string."""
        parser = OSMParser()
        result = parser.parse_string(sample_osm_xml)
        
        assert result['bounds'] is not None
        assert result['bounds']['min_lat'] == 39.45
        assert result['bounds']['max_lat'] == 39.55
        assert result['node_count'] == 4
        assert result['road_count'] == 2  # Only highway ways
    
    def test_parse_nodes(self, sample_osm_xml):
        """Test node parsing."""
        parser = OSMParser()
        parser.parse_string(sample_osm_xml)
        
        assert '1' in parser.nodes
        assert parser.nodes['1'] == (39.50, 116.70)
        assert parser.nodes['2'] == (39.51, 116.71)
    
    def test_parse_roads(self, sample_osm_xml):
        """Test road extraction."""
        parser = OSMParser()
        parser.parse_string(sample_osm_xml)
        
        assert len(parser.roads) == 2
        
        # Check first road
        road1 = parser.roads[0]
        assert road1['highway'] == 'primary'
        assert road1['name'] == 'Test Road'
        assert len(road1['coordinates']) == 3
    
    def test_get_road_edges(self, sample_osm_xml):
        """Test getting road edges for graph building."""
        parser = OSMParser()
        parser.parse_string(sample_osm_xml)
        
        edges = parser.get_road_edges()
        
        # Road 100 has 3 nodes = 2 edges
        # Road 101 has 2 nodes = 1 edge
        assert len(edges) == 3
        
        # Check edge format
        for edge in edges:
            assert len(edge) == 3
            assert isinstance(edge[0], tuple)
            assert isinstance(edge[1], tuple)
            assert isinstance(edge[2], str)
    
    def test_filter_non_road_ways(self, sample_osm_xml):
        """Test that non-road ways (buildings) are filtered out."""
        parser = OSMParser()
        parser.parse_string(sample_osm_xml)
        
        # Way 102 is a building, should not be in roads
        road_ids = [r['id'] for r in parser.roads]
        assert '102' not in road_ids
    
    def test_road_types(self):
        """Test that various road types are recognized."""
        road_types = [
            'motorway', 'trunk', 'primary', 'secondary',
            'tertiary', 'residential', 'unclassified'
        ]
        
        for road_type in road_types:
            xml = f'''<?xml version="1.0"?>
<osm version="0.6">
  <node id="1" lat="39.50" lon="116.70"/>
  <node id="2" lat="39.51" lon="116.71"/>
  <way id="1">
    <nd ref="1"/>
    <nd ref="2"/>
    <tag k="highway" v="{road_type}"/>
  </way>
</osm>'''
            parser = OSMParser()
            parser.parse_string(xml)
            assert len(parser.roads) == 1, f"Road type {road_type} not recognized"
    
    def test_get_road_network_data(self, sample_osm_xml):
        """Test getting data formatted for RoadNetworkPreprocessor."""
        parser = OSMParser()
        parser.parse_string(sample_osm_xml)
        
        data = parser.get_road_network_data()
        
        assert 'nodes' in data
        assert 'edges' in data
        assert len(data['nodes']) > 0
        assert len(data['edges']) > 0
        
        # Check node format
        for node in data['nodes']:
            assert 'id' in node
            assert 'lat' in node
            assert 'lon' in node
        
        # Check edge format
        for edge in data['edges']:
            assert 'from' in edge
            assert 'to' in edge
            assert 'road_type' in edge


class TestLoadOSMRoadNetwork:
    """Tests for loading OSM road network."""
    
    def test_load_nonexistent_file(self):
        """Test loading non-existent file raises error."""
        with pytest.raises(FileNotFoundError):
            load_osm_road_network('/nonexistent/path/map.osm')
    
    def test_get_road_network_returns_none_for_missing(self):
        """Test get_road_network returns None when file not found."""
        # Clear cache
        import osm_parser
        osm_parser._cached_road_network = None
        osm_parser._cached_osm_path = None
        
        result = get_road_network('/nonexistent/path.osm')
        assert result is None


class TestOSMParserEdgeCases:
    """Tests for edge cases in OSM parsing."""
    
    def test_empty_osm(self):
        """Test parsing empty OSM file."""
        xml = '''<?xml version="1.0"?>
<osm version="0.6">
</osm>'''
        parser = OSMParser()
        result = parser.parse_string(xml)
        
        assert result['node_count'] == 0
        assert result['road_count'] == 0
    
    def test_way_with_missing_nodes(self):
        """Test way referencing non-existent nodes."""
        xml = '''<?xml version="1.0"?>
<osm version="0.6">
  <node id="1" lat="39.50" lon="116.70"/>
  <way id="1">
    <nd ref="1"/>
    <nd ref="999"/>
    <tag k="highway" v="primary"/>
  </way>
</osm>'''
        parser = OSMParser()
        parser.parse_string(xml)
        
        # Way should be filtered out (only 1 valid coordinate)
        assert len(parser.roads) == 0
    
    def test_way_without_highway_tag(self):
        """Test way without highway tag is not a road."""
        xml = '''<?xml version="1.0"?>
<osm version="0.6">
  <node id="1" lat="39.50" lon="116.70"/>
  <node id="2" lat="39.51" lon="116.71"/>
  <way id="1">
    <nd ref="1"/>
    <nd ref="2"/>
    <tag k="name" v="Some Way"/>
  </way>
</osm>'''
        parser = OSMParser()
        parser.parse_string(xml)
        
        assert len(parser.roads) == 0
