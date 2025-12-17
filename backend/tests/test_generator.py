"""
Tests for Crime Data Generator Module.
Includes property-based tests using Hypothesis.
"""

import math
from datetime import datetime, timedelta
import pytest
from hypothesis import given, strategies as st, settings

from generator import CrimeDataGenerator
from models import BoundingBox


# ========== Test Fixtures ==========

@pytest.fixture
def generator():
    """Create a generator with fixed seed for reproducibility."""
    return CrimeDataGenerator(seed=42)


@pytest.fixture
def default_bounds():
    """Default bounding box for Langfang area."""
    return BoundingBox(
        min_lat=39.45,
        max_lat=39.55,
        min_lon=116.65,
        max_lon=116.80
    )


# ========== Hypothesis Strategies ==========

@st.composite
def valid_bounding_box(draw):
    """Generate valid bounding boxes."""
    min_lat = draw(st.floats(min_value=-89.0, max_value=89.0))
    lat_range = draw(st.floats(min_value=0.01, max_value=1.0))
    max_lat = min(min_lat + lat_range, 90.0)
    
    min_lon = draw(st.floats(min_value=-179.0, max_value=179.0))
    lon_range = draw(st.floats(min_value=0.01, max_value=1.0))
    max_lon = min(min_lon + lon_range, 180.0)
    
    return BoundingBox(min_lat=min_lat, max_lat=max_lat, min_lon=min_lon, max_lon=max_lon)


@st.composite
def valid_time_range(draw):
    """Generate valid time ranges."""
    start = draw(st.datetimes(
        min_value=datetime(2020, 1, 1),
        max_value=datetime(2024, 12, 31)
    ))
    duration_days = draw(st.integers(min_value=1, max_value=365))
    end = start + timedelta(days=duration_days)
    return start, end


# ========== Property-Based Tests ==========

class TestGeneratorProperties:
    """
    Property-based tests for CrimeDataGenerator.
    
    **Feature: crime-data-simulation, Property 1: Generated Coordinates Within Bounds**
    **Validates: Requirements 1.1, 1.3**
    """
    
    @given(
        bounds=valid_bounding_box(),
        count=st.integers(min_value=1, max_value=50),
        seed=st.integers(min_value=0, max_value=10000)
    )
    @settings(max_examples=100)
    def test_coordinates_within_bounds(self, bounds, count, seed):
        """
        Property 1: Generated Coordinates Within Bounds
        
        *For any* valid bounding box and generation count, all generated crime 
        records should have original coordinates (original_lat, original_lon) 
        that fall within the specified bounding box boundaries.
        
        **Feature: crime-data-simulation, Property 1: Generated Coordinates Within Bounds**
        **Validates: Requirements 1.1, 1.3**
        """
        generator = CrimeDataGenerator(seed=seed)
        time_start = datetime(2024, 1, 1)
        time_end = datetime(2024, 12, 31)
        
        records = generator.generate_records(
            count=count,
            bounds=bounds,
            time_start=time_start,
            time_end=time_end
        )
        
        for record in records:
            assert bounds.min_lat <= record.original_lat <= bounds.max_lat, \
                f"Latitude {record.original_lat} outside bounds [{bounds.min_lat}, {bounds.max_lat}]"
            assert bounds.min_lon <= record.original_lon <= bounds.max_lon, \
                f"Longitude {record.original_lon} outside bounds [{bounds.min_lon}, {bounds.max_lon}]"
    
    @given(
        bounds=valid_bounding_box(),
        count=st.integers(min_value=1, max_value=20),
        max_offset=st.floats(min_value=10.0, max_value=500.0),
        seed=st.integers(min_value=0, max_value=10000)
    )
    @settings(max_examples=100)
    def test_offset_distance_constraint(self, bounds, count, max_offset, seed):
        """
        Property 2: Offset Distance Constraint
        
        *For any* generated crime record, the distance between the original 
        coordinates and offset coordinates should be less than or equal to 
        the configured maximum offset distance.
        
        **Feature: crime-data-simulation, Property 2: Offset Distance Constraint**
        **Validates: Requirements 1.4**
        """
        generator = CrimeDataGenerator(seed=seed)
        time_start = datetime(2024, 1, 1)
        time_end = datetime(2024, 12, 31)
        
        records = generator.generate_records(
            count=count,
            bounds=bounds,
            time_start=time_start,
            time_end=time_end,
            max_offset_meters=max_offset
        )
        
        for record in records:
            distance = generator.calculate_offset_distance(
                record.original_lat, record.original_lon,
                record.offset_lat, record.offset_lon
            )
            # Allow small tolerance for floating point errors
            assert distance <= max_offset * 1.01, \
                f"Offset distance {distance}m exceeds max {max_offset}m"
    
    @given(
        bounds=valid_bounding_box(),
        count=st.integers(min_value=1, max_value=100),
        seed=st.integers(min_value=0, max_value=10000)
    )
    @settings(max_examples=100)
    def test_crime_type_validity(self, bounds, count, seed):
        """
        Property 3: Crime Type Validity
        
        *For any* generated crime record, the crime_type field should be one 
        of the predefined crime categories in the system configuration.
        
        **Feature: crime-data-simulation, Property 3: Crime Type Validity**
        **Validates: Requirements 1.5**
        """
        generator = CrimeDataGenerator(seed=seed)
        valid_types = CrimeDataGenerator.get_valid_crime_types()
        time_start = datetime(2024, 1, 1)
        time_end = datetime(2024, 12, 31)
        
        records = generator.generate_records(
            count=count,
            bounds=bounds,
            time_start=time_start,
            time_end=time_end
        )
        
        for record in records:
            assert record.crime_type in valid_types, \
                f"Invalid crime type: {record.crime_type}"
    
    @given(
        bounds=valid_bounding_box(),
        count=st.integers(min_value=1, max_value=50),
        time_range=valid_time_range(),
        seed=st.integers(min_value=0, max_value=10000)
    )
    @settings(max_examples=100)
    def test_timestamp_within_range(self, bounds, count, time_range, seed):
        """
        Property 4: Timestamp Within Range
        
        *For any* generated crime record with a specified time range, the 
        timestamp should fall within the start and end time boundaries (inclusive).
        
        **Feature: crime-data-simulation, Property 4: Timestamp Within Range**
        **Validates: Requirements 1.6**
        """
        generator = CrimeDataGenerator(seed=seed)
        time_start, time_end = time_range
        
        records = generator.generate_records(
            count=count,
            bounds=bounds,
            time_start=time_start,
            time_end=time_end
        )
        
        for record in records:
            assert time_start <= record.timestamp <= time_end, \
                f"Timestamp {record.timestamp} outside range [{time_start}, {time_end}]"


# ========== Unit Tests ==========

class TestGeneratorUnit:
    """Unit tests for CrimeDataGenerator."""
    
    def test_generate_records_count(self, generator, default_bounds):
        """Test that correct number of records are generated."""
        count = 10
        records = generator.generate_records(
            count=count,
            bounds=default_bounds,
            time_start=datetime(2024, 1, 1),
            time_end=datetime(2024, 12, 31)
        )
        assert len(records) == count
    
    def test_severity_range(self, generator, default_bounds):
        """Test that severity is within valid range."""
        records = generator.generate_records(
            count=100,
            bounds=default_bounds,
            time_start=datetime(2024, 1, 1),
            time_end=datetime(2024, 12, 31)
        )
        for record in records:
            assert 1 <= record.severity <= 5
    
    def test_reproducibility_with_seed(self, default_bounds):
        """Test that same seed produces same results."""
        gen1 = CrimeDataGenerator(seed=123)
        gen2 = CrimeDataGenerator(seed=123)
        
        records1 = gen1.generate_records(
            count=5,
            bounds=default_bounds,
            time_start=datetime(2024, 1, 1),
            time_end=datetime(2024, 12, 31)
        )
        records2 = gen2.generate_records(
            count=5,
            bounds=default_bounds,
            time_start=datetime(2024, 1, 1),
            time_end=datetime(2024, 12, 31)
        )
        
        for r1, r2 in zip(records1, records2):
            assert r1.original_lat == r2.original_lat
            assert r1.original_lon == r2.original_lon
            assert r1.crime_type == r2.crime_type
    
    def test_get_valid_crime_types(self):
        """Test that valid crime types are returned."""
        types = CrimeDataGenerator.get_valid_crime_types()
        assert len(types) == 6
        assert 'theft' in types
        assert 'robbery' in types
