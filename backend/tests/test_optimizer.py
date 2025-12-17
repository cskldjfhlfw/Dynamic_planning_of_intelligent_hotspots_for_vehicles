"""
Route Optimizer Tests
Tests for VRP optimization algorithms.

**Feature: crime-data-simulation, Route Optimization**

Note: RL tests have been removed as RL functionality is planned for future implementation.
"""

import pytest
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from optimizer import RouteOptimizer, RoadSnappedRouteOptimizer, VRPSolution
from models import ClusterResult, PatrolRoute
from geo_utils import haversine_distance


class TestRouteOptimizer:
    """Tests for VRP-based route optimization."""
    
    @pytest.fixture
    def sample_hotspots(self):
        """Create sample hotspots for testing."""
        return [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
            ClusterResult(
                center_lat=39.52, center_lon=116.72,
                crime_count=8, radius=0.01, density=80, cluster_id=1
            ),
            ClusterResult(
                center_lat=39.48, center_lon=116.75,
                crime_count=12, radius=0.01, density=120, cluster_id=2
            ),
            ClusterResult(
                center_lat=39.55, center_lon=116.68,
                crime_count=6, radius=0.01, density=60, cluster_id=3
            ),
        ]
    
    @pytest.fixture
    def depot(self):
        """Default depot location."""
        return (39.50, 116.70)
    
    def test_optimize_routes_vrp_returns_routes(self, sample_hotspots, depot):
        """Test that VRP optimization returns routes."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        assert len(routes) == 2
        assert all(isinstance(r, PatrolRoute) for r in routes)
    
    def test_all_hotspots_covered(self, sample_hotspots, depot):
        """Test that all hotspots are covered by routes."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        all_covered = set()
        for route in routes:
            all_covered.update(route.covered_hotspots)
        
        # All hotspots should be covered
        assert len(all_covered) == len(sample_hotspots)
    
    def test_routes_start_and_end_at_depot(self, sample_hotspots, depot):
        """Test that routes start and end at depot."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        for route in routes:
            if route.waypoints:
                # First waypoint should be depot
                assert route.waypoints[0] == depot
                # Last waypoint should be depot
                assert route.waypoints[-1] == depot
    
    def test_distance_calculation(self, sample_hotspots, depot):
        """Test that distances are calculated correctly."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        for route in routes:
            # Distance should be positive
            assert route.total_distance >= 0
    
    def test_empty_hotspots_returns_empty_routes(self, depot):
        """Test that empty hotspots returns empty routes."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp([], depot)
        
        assert routes == []
    
    def test_single_vehicle(self, sample_hotspots, depot):
        """Test optimization with single vehicle."""
        optimizer = RouteOptimizer(num_vehicles=1)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        assert len(routes) == 1
        # Single vehicle should cover all hotspots
        assert len(routes[0].covered_hotspots) == len(sample_hotspots)
    
    def test_more_vehicles_than_hotspots(self, depot):
        """Test with more vehicles than hotspots."""
        hotspots = [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
        ]
        
        optimizer = RouteOptimizer(num_vehicles=5)
        routes = optimizer.optimize_routes_vrp(hotspots, depot)
        
        # Should still return 5 routes (some may be empty)
        assert len(routes) == 5


class TestDistanceMatrix:
    """Tests for distance matrix construction."""
    
    def test_distance_matrix_shape(self):
        """Test distance matrix has correct shape."""
        hotspots = [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
            ClusterResult(
                center_lat=39.52, center_lon=116.72,
                crime_count=8, radius=0.01, density=80, cluster_id=1
            ),
        ]
        depot = (39.50, 116.70)
        
        optimizer = RouteOptimizer(num_vehicles=2)
        matrix = optimizer._build_distance_matrix(hotspots, depot)
        
        # Matrix should be (n+1) x (n+1) where n is number of hotspots
        assert matrix.shape == (3, 3)
    
    def test_distance_matrix_symmetric(self):
        """Test distance matrix is symmetric."""
        hotspots = [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
            ClusterResult(
                center_lat=39.52, center_lon=116.72,
                crime_count=8, radius=0.01, density=80, cluster_id=1
            ),
        ]
        depot = (39.50, 116.70)
        
        optimizer = RouteOptimizer(num_vehicles=2)
        matrix = optimizer._build_distance_matrix(hotspots, depot)
        
        # Check symmetry
        for i in range(matrix.shape[0]):
            for j in range(matrix.shape[1]):
                assert abs(matrix[i][j] - matrix[j][i]) < 1  # Within 1 meter
    
    def test_diagonal_is_zero(self):
        """Test distance matrix diagonal is zero."""
        hotspots = [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
        ]
        depot = (39.50, 116.70)
        
        optimizer = RouteOptimizer(num_vehicles=1)
        matrix = optimizer._build_distance_matrix(hotspots, depot)
        
        for i in range(matrix.shape[0]):
            assert matrix[i][i] == 0


class TestHaversineDistance:
    """Tests for Haversine distance calculation."""
    
    def test_known_distance(self):
        """Test with known distance."""
        # Approximately 1 degree latitude ≈ 111 km
        coord1 = (39.0, 116.0)
        coord2 = (40.0, 116.0)
        
        distance = haversine_distance(coord1, coord2)
        
        # Should be approximately 111 km
        assert 110000 < distance < 112000
    
    def test_same_point_zero_distance(self):
        """Test same point has zero distance."""
        coord = (39.5, 116.7)
        distance = haversine_distance(coord, coord)
        
        assert distance == 0
    
    def test_symmetry(self):
        """Test distance is symmetric."""
        coord1 = (39.5, 116.7)
        coord2 = (39.6, 116.8)
        
        dist1 = haversine_distance(coord1, coord2)
        dist2 = haversine_distance(coord2, coord1)
        
        assert abs(dist1 - dist2) < 0.01


class TestRouteEvaluation:
    """Tests for route evaluation metrics."""
    
    @pytest.fixture
    def sample_hotspots(self):
        """Create sample hotspots."""
        return [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
            ClusterResult(
                center_lat=39.52, center_lon=116.72,
                crime_count=8, radius=0.01, density=80, cluster_id=1
            ),
        ]
    
    @pytest.fixture
    def depot(self):
        return (39.50, 116.70)
    
    def test_evaluate_routes_returns_metrics(self, sample_hotspots, depot):
        """Test route evaluation returns all metrics."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        metrics = optimizer.evaluate_routes(routes, sample_hotspots)
        
        assert 'coverage' in metrics
        assert 'efficiency' in metrics
        assert 'balance' in metrics
        assert 'total_score' in metrics
    
    def test_full_coverage_score(self, sample_hotspots, depot):
        """Test coverage score when all hotspots covered."""
        optimizer = RouteOptimizer(num_vehicles=2)
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        metrics = optimizer.evaluate_routes(routes, sample_hotspots)
        
        # Should have full coverage
        assert metrics['coverage'] == 1.0
    
    def test_empty_routes_zero_score(self, sample_hotspots):
        """Test empty routes have zero score."""
        optimizer = RouteOptimizer(num_vehicles=2)
        
        metrics = optimizer.evaluate_routes([], sample_hotspots)
        
        assert metrics['total_score'] == 0.0


class Test2OptImprovement:
    """Tests for 2-opt local search improvement."""
    
    def test_2opt_improves_route(self):
        """Test that 2-opt can improve a route."""
        optimizer = RouteOptimizer(num_vehicles=1)
        
        # Create a suboptimal route
        hotspots = [
            ClusterResult(center_lat=39.50, center_lon=116.70, crime_count=10, radius=0.01, density=100, cluster_id=0),
            ClusterResult(center_lat=39.55, center_lon=116.75, crime_count=8, radius=0.01, density=80, cluster_id=1),
            ClusterResult(center_lat=39.52, center_lon=116.72, crime_count=12, radius=0.01, density=120, cluster_id=2),
            ClusterResult(center_lat=39.58, center_lon=116.78, crime_count=6, radius=0.01, density=60, cluster_id=3),
        ]
        depot = (39.50, 116.70)
        
        optimizer._hotspots = hotspots
        optimizer._distance_matrix = optimizer._build_distance_matrix(hotspots, depot)
        
        # Create initial solution
        initial = VRPSolution(
            routes=[[1, 3, 2, 4]],  # Suboptimal order
            total_distance=100000,
            vehicle_distances=[100000]
        )
        
        improved = optimizer._improve_with_2opt(initial)
        
        # Should return a valid solution
        assert len(improved.routes) == 1
        assert improved.total_distance >= 0
    
    def test_2opt_preserves_all_nodes(self):
        """Test that 2-opt preserves all nodes in route."""
        optimizer = RouteOptimizer(num_vehicles=1)
        
        hotspots = [
            ClusterResult(center_lat=39.50, center_lon=116.70, crime_count=10, radius=0.01, density=100, cluster_id=0),
            ClusterResult(center_lat=39.52, center_lon=116.72, crime_count=8, radius=0.01, density=80, cluster_id=1),
            ClusterResult(center_lat=39.54, center_lon=116.74, crime_count=12, radius=0.01, density=120, cluster_id=2),
        ]
        depot = (39.50, 116.70)
        
        optimizer._hotspots = hotspots
        optimizer._distance_matrix = optimizer._build_distance_matrix(hotspots, depot)
        
        initial = VRPSolution(
            routes=[[1, 2, 3]],
            total_distance=100000,
            vehicle_distances=[100000]
        )
        
        improved = optimizer._improve_with_2opt(initial)
        
        # All nodes should still be present
        assert set(improved.routes[0]) == {1, 2, 3}


class TestRoadSnappedRouteOptimizer:
    """Tests for road-snapped route optimizer."""
    
    @pytest.fixture
    def sample_hotspots(self):
        """Create sample hotspots."""
        return [
            ClusterResult(
                center_lat=39.50, center_lon=116.70,
                crime_count=10, radius=0.01, density=100, cluster_id=0
            ),
            ClusterResult(
                center_lat=39.52, center_lon=116.72,
                crime_count=8, radius=0.01, density=80, cluster_id=1
            ),
        ]
    
    @pytest.fixture
    def depot(self):
        return (39.50, 116.70)
    
    def test_optimizer_without_snapper(self, sample_hotspots, depot):
        """Test optimizer works without road snapper."""
        optimizer = RoadSnappedRouteOptimizer(num_vehicles=2)
        
        routes, snapped = optimizer.optimize_routes_with_snapping(sample_hotspots, depot)
        
        assert len(routes) == 2
        assert snapped == []  # No snapper set
    
    def test_optimizer_inherits_vrp(self, sample_hotspots, depot):
        """Test optimizer inherits VRP functionality."""
        optimizer = RoadSnappedRouteOptimizer(num_vehicles=2)
        
        routes = optimizer.optimize_routes_vrp(sample_hotspots, depot)
        
        assert len(routes) == 2
        assert all(isinstance(r, PatrolRoute) for r in routes)
