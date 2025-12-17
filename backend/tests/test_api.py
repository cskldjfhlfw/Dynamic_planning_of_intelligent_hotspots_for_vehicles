"""
API Integration Tests
Tests for REST API endpoints.

**Feature: crime-data-simulation, API Integration**
"""

import pytest
import sys
import os
import json

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app


@pytest.fixture
def app(tmp_path):
    """Create test application with temporary database."""
    db_path = str(tmp_path / "test_crime.db")
    app = create_app(db_path=db_path)
    app.config['TESTING'] = True
    
    # Reset module-level caches before each test
    from routes import reset_all_caches
    reset_all_caches()
    
    return app


@pytest.fixture
def client(app):
    """Create test client."""
    return app.test_client()


class TestHealthEndpoint:
    """Tests for health check endpoint."""
    
    def test_health_check(self, client):
        """Test health check returns healthy status."""
        response = client.get('/api/health')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['status'] == 'healthy'
        assert 'timestamp' in data


class TestCrimeGenerateEndpoint:
    """Tests for crime data generation endpoint."""
    
    def test_generate_crime_data(self, client):
        """Test generating crime data."""
        response = client.post('/api/crime/generate',
            data=json.dumps({
                'count': 50,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['success'] == True
        assert data['count'] == 50
    
    def test_generate_with_time_range(self, client):
        """Test generating with time range."""
        response = client.post('/api/crime/generate',
            data=json.dumps({
                'count': 10,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                },
                'time_range': {
                    'start': '2024-01-01T00:00:00',
                    'end': '2024-12-31T23:59:59'
                }
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 200
    
    def test_generate_missing_count(self, client):
        """Test error when count is missing."""
        response = client.post('/api/crime/generate',
            data=json.dumps({
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 400
    
    def test_generate_invalid_bounds(self, client):
        """Test error with invalid bounds."""
        response = client.post('/api/crime/generate',
            data=json.dumps({
                'count': 10,
                'bounds': {
                    'min_lat': 39.55,  # min > max
                    'max_lat': 39.45,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 400
    
    def test_generate_negative_count(self, client):
        """Test error with negative count."""
        response = client.post('/api/crime/generate',
            data=json.dumps({
                'count': -10,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 400


class TestCrimeRecordsEndpoint:
    """Tests for crime records query endpoint."""
    
    def test_get_records_empty(self, client):
        """Test getting records from empty database."""
        response = client.get('/api/crime/records')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'records' in data
        assert data['total'] == 0
    
    def test_get_records_with_data(self, client):
        """Test getting records after generation."""
        # First generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 20,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Then get records
        response = client.get('/api/crime/records')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data['records']) == 20
    
    def test_get_records_pagination(self, client):
        """Test pagination of records."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 50,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Get first page
        response = client.get('/api/crime/records?page=1&page_size=10')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert len(data['records']) == 10
        assert data['page'] == 1
    
    def test_filter_by_type(self, client):
        """Test filtering by crime type."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 100,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Filter by type
        response = client.get('/api/crime/records?type=theft')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        # All records should be theft
        for record in data['records']:
            assert record['crime_type'] == 'theft'
    
    def test_filter_invalid_type(self, client):
        """Test error with invalid crime type."""
        response = client.get('/api/crime/records?type=invalid_type')
        
        assert response.status_code == 400


class TestStatisticsEndpoint:
    """Tests for statistics endpoint."""
    
    def test_get_statistics_empty(self, client):
        """Test statistics on empty database."""
        response = client.get('/api/crime/statistics')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['total'] == 0
    
    def test_get_statistics_with_data(self, client):
        """Test statistics after generation."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 100,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        response = client.get('/api/crime/statistics')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['total'] == 100
        assert 'type_distribution' in data
        assert 'date_range' in data


class TestDeleteEndpoint:
    """Tests for delete endpoint."""
    
    def test_delete_all(self, client):
        """Test deleting all records."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 50,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Delete all
        response = client.delete('/api/crime/records')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['deleted_count'] == 50
        
        # Verify empty
        stats = client.get('/api/crime/statistics')
        stats_data = json.loads(stats.data)
        assert stats_data['total'] == 0
    
    def test_delete_by_type(self, client):
        """Test deleting by crime type."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 100,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Delete theft records
        response = client.delete('/api/crime/records?type=theft')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['deleted_count'] >= 0


class TestHotspotEndpoints:
    """Tests for hotspot analysis endpoints."""
    
    def test_analyze_hotspots(self, client):
        """Test hotspot analysis."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 200,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Analyze hotspots
        response = client.post('/api/hotspots/analyze',
            data=json.dumps({
                'eps': 0.01,
                'min_samples': 3
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'hotspots' in data
        assert 'count' in data
    
    def test_analyze_empty_database(self, client):
        """Test hotspot analysis on empty database."""
        response = client.post('/api/hotspots/analyze',
            data=json.dumps({}),
            content_type='application/json'
        )
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['count'] == 0
    
    def test_get_hotspots(self, client):
        """Test getting cached hotspots."""
        response = client.get('/api/hotspots')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'hotspots' in data


class TestRouteOptimizationEndpoints:
    """Tests for route optimization endpoints."""
    
    def test_optimize_routes_no_hotspots(self, client):
        """Test route optimization without hotspots."""
        response = client.post('/api/routes/optimize',
            data=json.dumps({
                'num_vehicles': 3
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 400
    
    def test_optimize_routes_with_hotspots(self, client):
        """Test route optimization with hotspots."""
        # Generate data
        client.post('/api/crime/generate',
            data=json.dumps({
                'count': 200,
                'bounds': {
                    'min_lat': 39.45,
                    'max_lat': 39.55,
                    'min_lon': 116.65,
                    'max_lon': 116.80
                }
            }),
            content_type='application/json'
        )
        
        # Analyze hotspots
        client.post('/api/hotspots/analyze',
            data=json.dumps({
                'eps': 0.01,
                'min_samples': 3
            }),
            content_type='application/json'
        )
        
        # Optimize routes
        response = client.post('/api/routes/optimize',
            data=json.dumps({
                'num_vehicles': 3,
                'algorithm': 'vrp'
            }),
            content_type='application/json'
        )
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'routes' in data
    
    def test_get_routes(self, client):
        """Test getting cached routes."""
        response = client.get('/api/routes')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'routes' in data


class TestAPIInfo:
    """Tests for API info endpoint."""
    
    def test_api_info(self, client):
        """Test API info endpoint."""
        response = client.get('/api/')
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'name' in data
        assert 'version' in data
        assert 'endpoints' in data
