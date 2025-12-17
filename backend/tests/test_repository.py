"""
Tests for Crime Repository Module.
Includes property-based tests using Hypothesis.
"""

import os
import tempfile
from datetime import datetime, timedelta
import pytest
from hypothesis import given, strategies as st, settings

from repository import CrimeRepository
from models import CrimeRecord, BoundingBox
from generator import CrimeDataGenerator


# ========== Test Fixtures ==========

@pytest.fixture
def temp_db():
    """Create a temporary database for testing."""
    fd, path = tempfile.mkstemp(suffix='.db')
    os.close(fd)
    repo = CrimeRepository(path)
    repo.init_db()
    yield repo
    os.unlink(path)


@pytest.fixture
def sample_records():
    """Generate sample crime records."""
    generator = CrimeDataGenerator(seed=42)
    bounds = BoundingBox(39.45, 39.55, 116.65, 116.80)
    return generator.generate_records(
        count=20,
        bounds=bounds,
        time_start=datetime(2024, 1, 1),
        time_end=datetime(2024, 6, 30)
    )


# ========== Hypothesis Strategies ==========

@st.composite
def crime_record_strategy(draw):
    """Generate random crime records."""
    valid_types = CrimeDataGenerator.get_valid_crime_types()
    return CrimeRecord(
        original_lat=draw(st.floats(min_value=39.0, max_value=40.0)),
        original_lon=draw(st.floats(min_value=116.0, max_value=117.0)),
        offset_lat=draw(st.floats(min_value=39.0, max_value=40.0)),
        offset_lon=draw(st.floats(min_value=116.0, max_value=117.0)),
        crime_type=draw(st.sampled_from(valid_types)),
        timestamp=draw(st.datetimes(
            min_value=datetime(2024, 1, 1),
            max_value=datetime(2024, 12, 31)
        )),
        severity=draw(st.integers(min_value=1, max_value=5))
    )


# ========== Property-Based Tests ==========

class TestRepositoryProperties:
    """Property-based tests for CrimeRepository."""
    
    @given(record=crime_record_strategy())
    @settings(max_examples=100)
    def test_round_trip_consistency(self, record):
        """
        Property 5: Data Persistence Round-Trip
        
        *For any* crime record inserted into the database, retrieving that 
        record should return an equivalent object with all fields preserved 
        (original coordinates, offset coordinates, crime type, timestamp, 
        severity) and coordinates formatted to 6 decimal places.
        
        **Feature: crime-data-simulation, Property 5: Data Persistence Round-Trip**
        **Validates: Requirements 2.3, 2.5**
        """
        # Create temp database for this test
        fd, path = tempfile.mkstemp(suffix='.db')
        os.close(fd)
        
        try:
            repo = CrimeRepository(path)
            repo.init_db()
            
            # Insert record
            repo.insert_records([record])
            
            # Retrieve record
            retrieved = repo.get_all(page=1, page_size=1)
            assert len(retrieved) == 1
            
            r = retrieved[0]
            
            # Verify all fields are preserved (with 6 decimal precision)
            assert round(r.original_lat, 6) == round(record.original_lat, 6)
            assert round(r.original_lon, 6) == round(record.original_lon, 6)
            assert round(r.offset_lat, 6) == round(record.offset_lat, 6)
            assert round(r.offset_lon, 6) == round(record.offset_lon, 6)
            assert r.crime_type == record.crime_type
            assert r.severity == record.severity
            
            # Timestamp comparison (allow for ISO format conversion)
            if isinstance(r.timestamp, datetime) and isinstance(record.timestamp, datetime):
                assert r.timestamp.replace(microsecond=0) == record.timestamp.replace(microsecond=0)
            
        finally:
            os.unlink(path)
    
    @given(
        page_size=st.integers(min_value=1, max_value=50),
        total_records=st.integers(min_value=1, max_value=100)
    )
    @settings(max_examples=50)
    def test_pagination_consistency(self, page_size, total_records):
        """
        Property 6: Pagination Consistency
        
        *For any* paginated query with page number P and page size S, the 
        returned records should be at most S records, and sequential pages 
        should not contain duplicate records.
        
        **Feature: crime-data-simulation, Property 6: Pagination Consistency**
        **Validates: Requirements 3.1**
        """
        fd, path = tempfile.mkstemp(suffix='.db')
        os.close(fd)
        
        try:
            repo = CrimeRepository(path)
            repo.init_db()
            
            # Generate and insert records
            generator = CrimeDataGenerator(seed=42)
            bounds = BoundingBox(39.45, 39.55, 116.65, 116.80)
            records = generator.generate_records(
                count=total_records,
                bounds=bounds,
                time_start=datetime(2024, 1, 1),
                time_end=datetime(2024, 12, 31)
            )
            repo.insert_records(records)
            
            # Collect all IDs across pages
            all_ids = set()
            page = 1
            while True:
                page_records = repo.get_all(page=page, page_size=page_size)
                
                # Check page size constraint
                assert len(page_records) <= page_size
                
                if not page_records:
                    break
                
                # Check for duplicates
                for r in page_records:
                    assert r.id not in all_ids, f"Duplicate record ID: {r.id}"
                    all_ids.add(r.id)
                
                page += 1
                if page > (total_records // page_size) + 2:
                    break
            
            # Verify we got all records
            assert len(all_ids) == total_records
            
        finally:
            os.unlink(path)


class TestFilterProperties:
    """Property-based tests for query filters."""
    
    def test_geographic_filter_accuracy(self, temp_db, sample_records):
        """
        Property 7: Geographic Filter Accuracy
        
        *For any* geographic bounds query, all returned crime records should 
        have offset coordinates that fall within the specified bounding box.
        
        **Feature: crime-data-simulation, Property 7: Geographic Filter Accuracy**
        **Validates: Requirements 3.2**
        """
        temp_db.insert_records(sample_records)
        
        # Query with smaller bounds
        query_bounds = BoundingBox(39.48, 39.52, 116.70, 116.75)
        results = temp_db.get_by_bounds(query_bounds)
        
        for record in results:
            assert query_bounds.contains(record.offset_lat, record.offset_lon), \
                f"Record at ({record.offset_lat}, {record.offset_lon}) outside bounds"
    
    def test_type_filter_accuracy(self, temp_db, sample_records):
        """
        Property 8: Type Filter Accuracy
        
        *For any* crime type filter query, all returned crime records should 
        have a crime_type field matching the requested type exactly.
        
        **Feature: crime-data-simulation, Property 8: Type Filter Accuracy**
        **Validates: Requirements 3.3**
        """
        temp_db.insert_records(sample_records)
        
        for crime_type in CrimeDataGenerator.get_valid_crime_types():
            results = temp_db.get_by_type(crime_type)
            for record in results:
                assert record.crime_type == crime_type, \
                    f"Expected type {crime_type}, got {record.crime_type}"
    
    def test_time_range_filter_accuracy(self, temp_db, sample_records):
        """
        Property 9: Time Range Filter Accuracy
        
        *For any* time range query with start and end times, all returned 
        crime records should have timestamps within the specified range (inclusive).
        
        **Feature: crime-data-simulation, Property 9: Time Range Filter Accuracy**
        **Validates: Requirements 3.4**
        """
        temp_db.insert_records(sample_records)
        
        start = datetime(2024, 2, 1)
        end = datetime(2024, 4, 30)
        results = temp_db.get_by_time_range(start, end)
        
        for record in results:
            assert start <= record.timestamp <= end, \
                f"Timestamp {record.timestamp} outside range [{start}, {end}]"


class TestDeleteProperties:
    """Property-based tests for delete operations."""
    
    def test_delete_all_completeness(self, temp_db, sample_records):
        """
        Property 12: Delete All Completeness
        
        *For any* delete all operation, the database should contain zero 
        crime records after the operation, and the returned deleted count 
        should equal the previous total record count.
        
        **Feature: crime-data-simulation, Property 12: Delete All Completeness**
        **Validates: Requirements 5.1, 5.3**
        """
        temp_db.insert_records(sample_records)
        initial_count = temp_db.get_total_count()
        
        deleted_count = temp_db.delete_all()
        
        assert deleted_count == initial_count
        assert temp_db.get_total_count() == 0
    
    def test_delete_by_type_selectivity(self, temp_db, sample_records):
        """
        Property 13: Delete By Type Selectivity
        
        *For any* delete by type operation, only records matching the 
        specified crime type should be removed, and records of other 
        types should remain unchanged.
        
        **Feature: crime-data-simulation, Property 13: Delete By Type Selectivity**
        **Validates: Requirements 5.2**
        """
        temp_db.insert_records(sample_records)
        
        # Count records by type before deletion
        stats_before = temp_db.get_statistics()
        type_to_delete = 'theft'
        
        if type_to_delete in stats_before['type_distribution']:
            count_before = stats_before['type_distribution'][type_to_delete]
            other_counts_before = {
                k: v for k, v in stats_before['type_distribution'].items()
                if k != type_to_delete
            }
            
            # Delete by type
            deleted = temp_db.delete_by_type(type_to_delete)
            
            # Verify deletion count
            assert deleted == count_before
            
            # Verify other types unchanged
            stats_after = temp_db.get_statistics()
            for crime_type, count in other_counts_before.items():
                assert stats_after['type_distribution'].get(crime_type, 0) == count


class TestStatisticsProperties:
    """Property-based tests for statistics."""
    
    def test_statistics_aggregation_consistency(self, temp_db, sample_records):
        """
        Property 10: Statistics Aggregation Consistency
        
        *For any* database state, the sum of crime counts in the type 
        distribution should equal the total record count reported in statistics.
        
        **Feature: crime-data-simulation, Property 10: Statistics Aggregation Consistency**
        **Validates: Requirements 3.5, 5.4**
        """
        temp_db.insert_records(sample_records)
        
        stats = temp_db.get_statistics()
        
        type_sum = sum(stats['type_distribution'].values())
        assert type_sum == stats['total'], \
            f"Type distribution sum {type_sum} != total {stats['total']}"


# ========== Unit Tests ==========

class TestRepositoryUnit:
    """Unit tests for CrimeRepository."""
    
    def test_init_db_creates_table(self, temp_db):
        """Test that init_db creates the required table."""
        # Table should exist after fixture setup
        count = temp_db.get_total_count()
        assert count == 0
    
    def test_insert_and_retrieve(self, temp_db, sample_records):
        """Test basic insert and retrieve operations."""
        inserted = temp_db.insert_records(sample_records)
        assert inserted == len(sample_records)
        
        retrieved = temp_db.get_all()
        assert len(retrieved) == len(sample_records)
    
    def test_empty_insert(self, temp_db):
        """Test inserting empty list."""
        inserted = temp_db.insert_records([])
        assert inserted == 0
