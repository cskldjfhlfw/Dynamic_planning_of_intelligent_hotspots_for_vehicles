"""
Clustering Service Tests
Tests for DBSCAN clustering algorithm.

**Feature: crime-data-simulation, Property 11: Clustering Uses Offset Coordinates**
**Validates: Requirements 4.1**
"""

import pytest
import sys
import os
from datetime import datetime
from hypothesis import given, strategies as st, settings

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from clustering import ClusteringService
from models import CrimeRecord, ClusterResult


class TestClusteringService:
    """Tests for DBSCAN clustering service."""
    
    @pytest.fixture
    def service(self):
        """Create clustering service with default parameters."""
        return ClusteringService(eps=0.01, min_samples=3)
    
    @pytest.fixture
    def sample_records(self):
        """Create sample crime records for testing."""
        # Create clustered records
        records = []
        
        # Cluster 1: around (39.50, 116.70)
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=39.50 + i * 0.001,
                original_lon=116.70 + i * 0.001,
                offset_lat=39.50 + i * 0.002,
                offset_lon=116.70 + i * 0.002,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        # Cluster 2: around (39.55, 116.75)
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=39.55 + i * 0.001,
                original_lon=116.75 + i * 0.001,
                offset_lat=39.55 + i * 0.002,
                offset_lon=116.75 + i * 0.002,
                crime_type='robbery',
                timestamp=datetime.now(),
                severity=4
            ))
        
        return records
    
    def test_analyze_hotspots_returns_clusters(self, service, sample_records):
        """Test that analyze_hotspots returns cluster results."""
        hotspots = service.analyze_hotspots(sample_records)
        
        assert isinstance(hotspots, list)
        assert all(isinstance(h, ClusterResult) for h in hotspots)
    
    def test_cluster_count(self, service, sample_records):
        """Test that correct number of clusters are found."""
        hotspots = service.analyze_hotspots(sample_records)
        
        # Should find at least 1 cluster
        assert len(hotspots) >= 1
    
    def test_cluster_has_required_fields(self, service, sample_records):
        """Test that clusters have all required fields."""
        hotspots = service.analyze_hotspots(sample_records)
        
        for hotspot in hotspots:
            assert hasattr(hotspot, 'center_lat')
            assert hasattr(hotspot, 'center_lon')
            assert hasattr(hotspot, 'crime_count')
            assert hasattr(hotspot, 'radius')
            assert hasattr(hotspot, 'density')
    
    def test_insufficient_data_returns_empty(self, service):
        """Test that insufficient data returns empty list."""
        # Only 2 records, but min_samples is 3
        records = [
            CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50, offset_lon=116.70,
                crime_type='theft', timestamp=datetime.now(), severity=3
            ),
            CrimeRecord(
                original_lat=39.51, original_lon=116.71,
                offset_lat=39.51, offset_lon=116.71,
                crime_type='theft', timestamp=datetime.now(), severity=3
            ),
        ]
        
        hotspots = service.analyze_hotspots(records)
        
        assert hotspots == []
    
    def test_empty_records_returns_empty(self, service):
        """Test that empty records returns empty list."""
        hotspots = service.analyze_hotspots([])
        
        assert hotspots == []


class TestClusteringUsesOffsetCoordinates:
    """
    Property Test: Clustering Uses Offset Coordinates
    
    **Feature: crime-data-simulation, Property 11: Clustering Uses Offset Coordinates**
    **Validates: Requirements 4.1**
    
    For any hotspot analysis result, the cluster centers should be computed
    from offset coordinates (not original coordinates) of the crime records.
    """
    
    def test_clustering_uses_offset_not_original(self):
        """Test that clustering uses offset coordinates, not original."""
        service = ClusteringService(eps=0.02, min_samples=3)
        
        # Create records where original and offset are very different
        records = []
        
        # Original coordinates are far apart (no cluster)
        # But offset coordinates are close together (should cluster)
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=39.50 + i * 0.1,  # Far apart
                original_lon=116.70 + i * 0.1,
                offset_lat=39.50 + i * 0.002,  # Close together
                offset_lon=116.70 + i * 0.002,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        hotspots = service.analyze_hotspots(records)
        
        # Should find cluster based on offset coordinates
        assert len(hotspots) >= 1
        
        # Cluster center should be near offset coordinates, not original
        if hotspots:
            center_lat = hotspots[0].center_lat
            center_lon = hotspots[0].center_lon
            
            # Center should be near 39.50, 116.70 (offset area)
            # Not near 39.70, 116.90 (original area)
            assert 39.49 < center_lat < 39.52
            assert 116.69 < center_lon < 116.72
    
    @given(
        offset_base_lat=st.floats(min_value=39.0, max_value=40.0),
        offset_base_lon=st.floats(min_value=116.0, max_value=117.0),
    )
    @settings(max_examples=20)
    def test_cluster_center_near_offset_coordinates(self, offset_base_lat, offset_base_lon):
        """
        Property test: cluster centers are computed from offset coordinates.
        
        **Feature: crime-data-simulation, Property 11: Clustering Uses Offset Coordinates**
        """
        service = ClusteringService(eps=0.02, min_samples=3)
        
        # Create records with offset coordinates clustered around base
        records = []
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=0.0,  # Original at (0, 0) - very far
                original_lon=0.0,
                offset_lat=offset_base_lat + i * 0.001,
                offset_lon=offset_base_lon + i * 0.001,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        hotspots = service.analyze_hotspots(records)
        
        if hotspots:
            # Cluster center should be near offset base, not (0, 0)
            center_lat = hotspots[0].center_lat
            center_lon = hotspots[0].center_lon
            
            # Should be within 0.1 degrees of offset base
            assert abs(center_lat - offset_base_lat) < 0.1
            assert abs(center_lon - offset_base_lon) < 0.1


class TestClusterStatistics:
    """Tests for cluster statistics calculation."""
    
    @pytest.fixture
    def service(self):
        return ClusteringService(eps=0.02, min_samples=3)
    
    def test_crime_count_matches_cluster_size(self, service):
        """Test that crime_count matches actual cluster size."""
        records = []
        for i in range(10):
            records.append(CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50 + i * 0.001,
                offset_lon=116.70 + i * 0.001,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        hotspots = service.analyze_hotspots(records)
        
        if hotspots:
            total_in_clusters = sum(h.crime_count for h in hotspots)
            # Total should be <= number of records (some may be noise)
            assert total_in_clusters <= len(records)
    
    def test_radius_is_positive(self, service):
        """Test that cluster radius is positive."""
        records = []
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50 + i * 0.002,
                offset_lon=116.70 + i * 0.002,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        hotspots = service.analyze_hotspots(records)
        
        for hotspot in hotspots:
            assert hotspot.radius >= 0
    
    def test_density_is_positive(self, service):
        """Test that cluster density is positive."""
        records = []
        for i in range(5):
            records.append(CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50 + i * 0.002,
                offset_lon=116.70 + i * 0.002,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        hotspots = service.analyze_hotspots(records)
        
        for hotspot in hotspots:
            assert hotspot.density > 0


class TestClusteringParameters:
    """Tests for clustering parameter effects."""
    
    def test_larger_eps_more_points_in_cluster(self):
        """Test that larger eps includes more points in clusters."""
        records = []
        for i in range(10):
            records.append(CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50 + i * 0.005,
                offset_lon=116.70 + i * 0.005,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        service_small = ClusteringService(eps=0.01, min_samples=3)
        service_large = ClusteringService(eps=0.05, min_samples=3)
        
        hotspots_small = service_small.analyze_hotspots(records)
        hotspots_large = service_large.analyze_hotspots(records)
        
        # Larger eps should result in fewer, larger clusters
        if hotspots_small and hotspots_large:
            total_small = sum(h.crime_count for h in hotspots_small)
            total_large = sum(h.crime_count for h in hotspots_large)
            assert total_large >= total_small
    
    def test_higher_min_samples_fewer_clusters(self):
        """Test that higher min_samples results in fewer clusters."""
        records = []
        for i in range(10):
            records.append(CrimeRecord(
                original_lat=39.50, original_lon=116.70,
                offset_lat=39.50 + i * 0.002,
                offset_lon=116.70 + i * 0.002,
                crime_type='theft',
                timestamp=datetime.now(),
                severity=3
            ))
        
        service_low = ClusteringService(eps=0.02, min_samples=2)
        service_high = ClusteringService(eps=0.02, min_samples=8)
        
        hotspots_low = service_low.analyze_hotspots(records)
        hotspots_high = service_high.analyze_hotspots(records)
        
        # Higher min_samples should result in fewer or equal clusters
        assert len(hotspots_high) <= len(hotspots_low)


class TestRadiusConversion:
    """Tests for radius unit conversion."""
    
    def test_radius_to_meters(self):
        """Test radius conversion from degrees to meters."""
        service = ClusteringService()
        
        # At equator, 1 degree ≈ 111 km
        radius_degrees = 0.01  # About 1.1 km
        latitude = 39.5
        
        radius_meters = service.radius_to_meters(radius_degrees, latitude)
        
        # Should be approximately 1000-1200 meters
        assert 800 < radius_meters < 1500
