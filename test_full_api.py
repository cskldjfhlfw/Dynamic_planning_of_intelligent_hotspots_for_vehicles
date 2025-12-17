"""
Full API Integration Test Script
Tests all API endpoints with real HTTP requests.
"""

import requests
import json
import time

BASE_URL = "http://localhost:5000/api"

def test_health():
    """Test health endpoint."""
    print("\n1. Testing Health Check...")
    response = requests.get(f"{BASE_URL}/health")
    assert response.status_code == 200
    data = response.json()
    assert data['status'] == 'healthy'
    print(f"   ✓ Health check passed: {data['status']}")

def test_generate_crime_data():
    """Test crime data generation."""
    print("\n2. Testing Crime Data Generation...")
    response = requests.post(f"{BASE_URL}/crime/generate", json={
        "count": 100,
        "bounds": {
            "min_lat": 39.45,
            "max_lat": 39.55,
            "min_lon": 116.65,
            "max_lon": 116.80
        },
        "time_range": {
            "start": "2024-01-01T00:00:00",
            "end": "2024-12-31T23:59:59"
        },
        "max_offset": 100
    })
    assert response.status_code == 200
    data = response.json()
    assert data['success'] == True
    assert data['count'] == 100
    print(f"   ✓ Generated {data['count']} crime records")

def test_get_records():
    """Test getting crime records."""
    print("\n3. Testing Get Crime Records...")
    response = requests.get(f"{BASE_URL}/crime/records", params={
        "page": 1,
        "page_size": 10
    })
    assert response.status_code == 200
    data = response.json()
    assert 'records' in data
    assert len(data['records']) <= 10
    print(f"   ✓ Retrieved {len(data['records'])} records (page 1)")

def test_filter_by_type():
    """Test filtering by crime type."""
    print("\n4. Testing Filter by Type...")
    response = requests.get(f"{BASE_URL}/crime/records", params={
        "type": "theft"
    })
    assert response.status_code == 200
    data = response.json()
    for record in data['records']:
        assert record['crime_type'] == 'theft'
    print(f"   ✓ Filtered {len(data['records'])} theft records")

def test_statistics():
    """Test statistics endpoint."""
    print("\n5. Testing Statistics...")
    response = requests.get(f"{BASE_URL}/crime/statistics")
    assert response.status_code == 200
    data = response.json()
    assert 'total' in data
    assert 'type_distribution' in data
    print(f"   ✓ Total records: {data['total']}")
    print(f"   ✓ Type distribution: {data['type_distribution']}")

def test_hotspot_analysis():
    """Test hotspot analysis."""
    print("\n6. Testing Hotspot Analysis...")
    response = requests.post(f"{BASE_URL}/hotspots/analyze", json={
        "eps": 0.01,
        "min_samples": 3
    })
    assert response.status_code == 200
    data = response.json()
    assert 'hotspots' in data
    print(f"   ✓ Found {data['count']} hotspots")
    
    if data['hotspots']:
        hotspot = data['hotspots'][0]
        print(f"   ✓ Top hotspot: {hotspot['crime_count']} crimes at ({hotspot['center_lat']:.4f}, {hotspot['center_lon']:.4f})")

def test_route_optimization():
    """Test route optimization."""
    print("\n7. Testing Route Optimization...")
    response = requests.post(f"{BASE_URL}/routes/optimize", json={
        "num_vehicles": 3,
        "algorithm": "vrp"
    })
    assert response.status_code == 200
    data = response.json()
    assert 'routes' in data
    print(f"   ✓ Generated {len(data['routes'])} patrol routes")
    
    total_distance = 0
    for route in data['routes']:
        total_distance += route['total_distance']
        print(f"   - Vehicle {route['vehicle_id']}: {len(route['waypoints'])} waypoints, {route['total_distance']:.0f}m")
    
    print(f"   ✓ Total patrol distance: {total_distance/1000:.2f} km")

def test_rl_optimization():
    """Test RL-based route optimization."""
    print("\n8. Testing RL Route Optimization...")
    response = requests.post(f"{BASE_URL}/routes/optimize", json={
        "num_vehicles": 2,
        "algorithm": "rl"
    })
    assert response.status_code == 200
    data = response.json()
    assert 'routes' in data
    print(f"   ✓ RL optimization generated {len(data['routes'])} routes")

def test_delete_by_type():
    """Test deleting by type."""
    print("\n9. Testing Delete by Type...")
    response = requests.delete(f"{BASE_URL}/crime/records", params={
        "type": "vandalism"
    })
    assert response.status_code == 200
    data = response.json()
    print(f"   ✓ Deleted {data['deleted_count']} vandalism records")

def test_api_info():
    """Test API info endpoint."""
    print("\n10. Testing API Info...")
    response = requests.get(f"{BASE_URL}/")
    assert response.status_code == 200
    data = response.json()
    assert 'name' in data
    assert 'version' in data
    print(f"   ✓ API: {data['name']} v{data['version']}")

def run_all_tests():
    """Run all API tests."""
    print("=" * 60)
    print("Running Full API Integration Tests")
    print("=" * 60)
    
    try:
        test_health()
        test_generate_crime_data()
        test_get_records()
        test_filter_by_type()
        test_statistics()
        test_hotspot_analysis()
        test_route_optimization()
        test_rl_optimization()
        test_delete_by_type()
        test_api_info()
        
        print("\n" + "=" * 60)
        print("All API tests passed! ✓")
        print("=" * 60)
        
    except AssertionError as e:
        print(f"\n✗ Test failed: {e}")
    except requests.exceptions.ConnectionError:
        print("\n✗ Could not connect to API. Make sure the server is running.")
    except Exception as e:
        print(f"\n✗ Error: {e}")

if __name__ == "__main__":
    run_all_tests()
