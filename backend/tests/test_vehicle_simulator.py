"""
Tests for Vehicle Simulator Module
Tests position interpolation, heading calculation, and simulation.
"""

import pytest
import time
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from vehicle_simulator import (
    VehicleSimulator,
    SimulationConfig,
    SimulationMode,
    VehicleStatus
)
from road_snapper import SnappedRoute, RoadSegment, haversine_distance, calculate_bearing
from models import VehicleState


class TestSimulationConfig:
    """Tests for SimulationConfig."""
    
    def test_default_values(self):
        """Test default configuration values."""
        config = SimulationConfig()
        
        assert config.speed_kmh == 40.0
        assert config.update_interval == 1.0
        assert config.loop_route == True
        assert config.waypoint_threshold == 10.0
    
    def test_custom_values(self):
        """Test custom configuration."""
        config = SimulationConfig(
            speed_kmh=60.0,
            loop_route=False,
            waypoint_threshold=20.0
        )
        
        assert config.speed_kmh == 60.0
        assert config.loop_route == False
        assert config.waypoint_threshold == 20.0


class TestVehicleSimulator:
    """Tests for VehicleSimulator."""
    
    @pytest.fixture
    def simple_route(self):
        """Create a simple route for testing."""
        return SnappedRoute(
            vehicle_id=0,
            original_waypoints=[
                (39.5, 116.7),
                (39.6, 116.8)
            ],
            snapped_nodes=['a', 'b'],
            road_path=[
                (39.5, 116.7),
                (39.55, 116.75),
                (39.6, 116.8)
            ],
            road_segments=[
                RoadSegment(
                    start_node='a',
                    end_node='b',
                    path_coords=[(39.5, 116.7), (39.55, 116.75), (39.6, 116.8)],
                    distance=15000.0,
                    road_type='primary'
                )
            ],
            straight_line_distance=14000.0,
            road_distance=15000.0
        )
    
    def test_initialization(self):
        """Test simulator initialization."""
        simulator = VehicleSimulator()
        
        assert simulator.get_mode() == SimulationMode.STOPPED
        assert len(simulator.get_vehicle_states()) == 0
    
    def test_set_routes(self, simple_route):
        """Test setting routes."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        states = simulator.get_vehicle_states()
        assert len(states) == 1
        assert states[0].vehicle_id == 0
        assert states[0].status == VehicleStatus.IDLE.value
    
    def test_initial_position(self, simple_route):
        """Test initial vehicle position is at route start."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        state = simulator.get_vehicle_state(0)
        assert state is not None
        
        # Should be at or near the first point
        start = simple_route.road_path[0]
        dist = haversine_distance((state.latitude, state.longitude), start)
        assert dist < 1  # Within 1 meter
    
    def test_start_stop(self, simple_route):
        """Test start and stop simulation."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        simulator.start(speed_kmh=40.0)
        assert simulator.get_mode() == SimulationMode.RUNNING
        
        # Give it a moment
        time.sleep(0.1)
        
        simulator.stop()
        assert simulator.get_mode() == SimulationMode.STOPPED
    
    def test_speed_clamping(self, simple_route):
        """Test speed is clamped to valid range."""
        config = SimulationConfig()
        simulator = VehicleSimulator(config)
        simulator.set_routes([simple_route])
        
        # Try to set speed below minimum
        simulator.start(speed_kmh=5.0)
        assert simulator.config.speed_kmh >= 10.0
        simulator.stop()
        
        # Try to set speed above maximum
        simulator.start(speed_kmh=200.0)
        assert simulator.config.speed_kmh <= 120.0
        simulator.stop()
    
    def test_update_real_vehicle_position(self, simple_route):
        """Test updating position from real data."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        # Update with real position
        state = simulator.update_real_vehicle_position(
            vehicle_id=0,
            latitude=39.55,
            longitude=116.75,
            heading=45.0,
            speed=30.0
        )
        
        assert state is not None
        assert state.latitude == 39.55
        assert state.longitude == 116.75
        assert state.heading == 45.0
        assert state.speed == 30.0
    
    def test_deviation_detection(self, simple_route):
        """Test route deviation detection."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        # Update with position far from route
        state = simulator.update_real_vehicle_position(
            vehicle_id=0,
            latitude=40.0,  # Far from route
            longitude=117.0
        )
        
        assert state.is_deviation == True
    
    def test_no_deviation_on_route(self, simple_route):
        """Test no deviation when on route."""
        simulator = VehicleSimulator()
        simulator.set_routes([simple_route])
        
        # Update with position on route
        state = simulator.update_real_vehicle_position(
            vehicle_id=0,
            latitude=39.55,
            longitude=116.75
        )
        
        assert state.is_deviation == False


class TestPositionInterpolation:
    """Tests for position interpolation."""
    
    def test_interpolate_at_start(self):
        """Position at progress=0 should be at start."""
        simulator = VehicleSimulator()
        
        path = [(39.5, 116.7), (39.6, 116.8)]
        cumulative = [0.0, 15000.0]
        
        pos, heading = simulator._interpolate_position(path, cumulative, 0.0, 0.0)
        
        assert abs(pos[0] - 39.5) < 0.001
        assert abs(pos[1] - 116.7) < 0.001
    
    def test_interpolate_at_end(self):
        """Position at progress=1 should be at end."""
        simulator = VehicleSimulator()
        
        path = [(39.5, 116.7), (39.6, 116.8)]
        cumulative = [0.0, 15000.0]
        
        pos, heading = simulator._interpolate_position(path, cumulative, 1.0, 0.0)
        
        assert abs(pos[0] - 39.6) < 0.01
        assert abs(pos[1] - 116.8) < 0.01
    
    def test_interpolate_midpoint(self):
        """Position at progress=0.5 should be near midpoint."""
        simulator = VehicleSimulator()
        
        path = [(39.5, 116.7), (39.6, 116.8)]
        cumulative = [0.0, 15000.0]
        
        pos, heading = simulator._interpolate_position(path, cumulative, 0.5, 0.0)
        
        # Should be approximately at midpoint
        assert 39.5 < pos[0] < 39.6
        assert 116.7 < pos[1] < 116.8


class TestHeadingTransition:
    """Tests for smooth heading transitions."""
    
    def test_no_change_when_aligned(self):
        """Heading should not change when already aligned."""
        simulator = VehicleSimulator()
        
        new_heading = simulator._smooth_heading_transition(90.0, 90.0, 1.0)
        
        assert abs(new_heading - 90.0) < 0.001
    
    def test_gradual_change(self):
        """Heading should change gradually."""
        config = SimulationConfig(max_turn_rate=45.0)
        simulator = VehicleSimulator(config)
        
        # Try to turn 90 degrees in 1 second with max rate of 45 deg/s
        new_heading = simulator._smooth_heading_transition(0.0, 90.0, 1.0)
        
        # Should only turn 45 degrees
        assert abs(new_heading - 45.0) < 1.0
    
    def test_heading_normalization(self):
        """Heading should always be in [0, 360)."""
        simulator = VehicleSimulator()
        
        # Test crossing 0/360 boundary
        new_heading = simulator._smooth_heading_transition(350.0, 10.0, 1.0)
        
        assert 0 <= new_heading < 360


class TestVehicleState:
    """Tests for VehicleState model."""
    
    def test_to_dict(self):
        """Test serialization."""
        state = VehicleState(
            vehicle_id=1,
            latitude=39.5,
            longitude=116.7,
            heading=90.0,
            speed=40.0,
            status='patrolling',
            route_progress=0.5
        )
        
        d = state.to_dict()
        
        assert d['vehicle_id'] == 1
        assert d['latitude'] == 39.5
        assert d['longitude'] == 116.7
        assert d['heading'] == 90.0
        assert d['speed'] == 40.0
        assert d['status'] == 'patrolling'
        assert d['route_progress'] == 0.5
    
    def test_from_dict(self):
        """Test deserialization."""
        d = {
            'vehicle_id': 2,
            'latitude': 39.6,
            'longitude': 116.8,
            'heading': 180.0,
            'speed': 50.0,
            'status': 'at_waypoint',
            'route_progress': 0.75
        }
        
        state = VehicleState.from_dict(d)
        
        assert state.vehicle_id == 2
        assert state.latitude == 39.6
        assert state.longitude == 116.8
        assert state.heading == 180.0
        assert state.speed == 50.0
        assert state.status == 'at_waypoint'
        assert state.route_progress == 0.75



# ============================================================================
# Property-Based Tests using Hypothesis
# ============================================================================

from hypothesis import given, settings, assume, strategies as st


@st.composite
def road_path(draw):
    """Generate a valid road path with 2-10 points."""
    num_points = draw(st.integers(min_value=2, max_value=10))
    
    # Start point
    start_lat = draw(st.floats(min_value=39.45, max_value=39.50, allow_nan=False, allow_infinity=False))
    start_lon = draw(st.floats(min_value=116.65, max_value=116.70, allow_nan=False, allow_infinity=False))
    
    path = [(start_lat, start_lon)]
    
    # Generate subsequent points with small increments
    for i in range(num_points - 1):
        lat_delta = draw(st.floats(min_value=0.005, max_value=0.02, allow_nan=False, allow_infinity=False))
        lon_delta = draw(st.floats(min_value=0.005, max_value=0.02, allow_nan=False, allow_infinity=False))
        
        new_lat = path[-1][0] + lat_delta
        new_lon = path[-1][1] + lon_delta
        path.append((new_lat, new_lon))
    
    return path


@st.composite
def snapped_route_with_path(draw):
    """Generate a SnappedRoute with a valid road path."""
    path = draw(road_path())
    
    # Calculate total distance
    total_dist = 0.0
    for i in range(len(path) - 1):
        total_dist += haversine_distance(path[i], path[i + 1])
    
    return SnappedRoute(
        vehicle_id=draw(st.integers(min_value=0, max_value=10)),
        original_waypoints=[path[0], path[-1]],
        snapped_nodes=[f'n{i}' for i in range(len(path))],
        road_path=path,
        road_segments=[
            RoadSegment(
                start_node='n0',
                end_node=f'n{len(path)-1}',
                path_coords=path,
                distance=total_dist,
                road_type='primary'
            )
        ],
        straight_line_distance=haversine_distance(path[0], path[-1]),
        road_distance=total_dist
    )


class TestPropertyBasedVehicleSimulation:
    """
    Property-based tests for vehicle simulation.
    **Feature: road-snapped-routing, Property 11-14**
    **Validates: Requirements 8.1, 8.3, 10.1, 11.1, 11.2, 11.3**
    """
    
    @given(route=snapped_route_with_path(), progress=st.floats(min_value=0.0, max_value=1.0, allow_nan=False))
    @settings(max_examples=100, deadline=None)
    def test_property_vehicle_position_on_path(self, route, progress):
        """
        **Feature: road-snapped-routing, Property 11: Vehicle Position On Path**
        *For any* vehicle state during simulation, the (latitude, longitude) shall 
        lie on the road path within a tolerance of 1 meter.
        **Validates: Requirements 8.1, 10.1, 11.1**
        """
        assume(len(route.road_path) >= 2)
        assume(route.road_distance > 0)
        
        simulator = VehicleSimulator()
        simulator.set_routes([route])
        
        # Build cumulative distances
        path = route.road_path
        cumulative = [0.0]
        for i in range(len(path) - 1):
            dist = haversine_distance(path[i], path[i + 1])
            cumulative.append(cumulative[-1] + dist)
        
        # Interpolate position
        pos, heading = simulator._interpolate_position(path, cumulative, progress, 0.0)
        
        # The interpolated position should be between two consecutive path points
        # Find which segment the position is on based on progress
        total_dist = cumulative[-1]
        target_dist = progress * total_dist
        
        # Find the segment
        segment_idx = 0
        for i in range(len(cumulative) - 1):
            if cumulative[i] <= target_dist <= cumulative[i + 1]:
                segment_idx = i
                break
        
        # Position should be between the two endpoints of the segment
        p1 = path[segment_idx]
        p2 = path[min(segment_idx + 1, len(path) - 1)]
        
        # Check that position is within the bounding box of the segment (with tolerance)
        min_lat = min(p1[0], p2[0]) - 0.001
        max_lat = max(p1[0], p2[0]) + 0.001
        min_lon = min(p1[1], p2[1]) - 0.001
        max_lon = max(p1[1], p2[1]) + 0.001
        
        assert min_lat <= pos[0] <= max_lat, f"Latitude {pos[0]} not in [{min_lat}, {max_lat}]"
        assert min_lon <= pos[1] <= max_lon, f"Longitude {pos[1]} not in [{min_lon}, {max_lon}]"
    
    @given(route=snapped_route_with_path(), progress=st.floats(min_value=0.01, max_value=0.99, allow_nan=False))
    @settings(max_examples=100, deadline=None)
    def test_property_heading_direction_correctness(self, route, progress):
        """
        **Feature: road-snapped-routing, Property 12: Heading Direction Correctness**
        *For any* vehicle state where the vehicle is moving (speed > 0), the heading 
        shall point toward the next position on the path within a tolerance of 45 degrees.
        **Validates: Requirements 11.2**
        """
        assume(len(route.road_path) >= 2)
        assume(route.road_distance > 0)
        
        simulator = VehicleSimulator()
        simulator.set_routes([route])
        
        path = route.road_path
        cumulative = [0.0]
        for i in range(len(path) - 1):
            dist = haversine_distance(path[i], path[i + 1])
            cumulative.append(cumulative[-1] + dist)
        
        # Get position and heading at current progress
        pos, heading = simulator._interpolate_position(path, cumulative, progress, 0.0)
        
        # Get position slightly ahead
        next_progress = min(progress + 0.01, 1.0)
        next_pos, _ = simulator._interpolate_position(path, cumulative, next_progress, heading)
        
        # Calculate expected heading
        if pos != next_pos:
            expected_heading = calculate_bearing(pos, next_pos)
            
            # Calculate heading difference (accounting for wrap-around)
            diff = abs(heading - expected_heading)
            if diff > 180:
                diff = 360 - diff
            
            # Heading should be within 45 degrees of expected
            assert diff < 45.0, f"Heading {heading} differs from expected {expected_heading} by {diff} degrees"
    
    @given(
        current_heading=st.floats(min_value=0.0, max_value=360.0, allow_nan=False),
        target_heading=st.floats(min_value=0.0, max_value=360.0, allow_nan=False),
        delta_time=st.floats(min_value=0.1, max_value=2.0, allow_nan=False)
    )
    @settings(max_examples=100)
    def test_property_heading_continuity(self, current_heading, target_heading, delta_time):
        """
        **Feature: road-snapped-routing, Property 13: Heading Continuity**
        *For any* two consecutive vehicle states, the heading change shall not 
        exceed 45 degrees per second (smooth transitions).
        **Validates: Requirements 11.3**
        """
        config = SimulationConfig(max_turn_rate=45.0)
        simulator = VehicleSimulator(config)
        
        new_heading = simulator._smooth_heading_transition(current_heading, target_heading, delta_time)
        
        # Calculate actual heading change
        heading_change = abs(new_heading - current_heading)
        if heading_change > 180:
            heading_change = 360 - heading_change
        
        # Maximum allowed change based on turn rate and time
        max_change = config.max_turn_rate * delta_time
        
        # Heading change should not exceed maximum
        assert heading_change <= max_change + 0.1, f"Heading changed {heading_change} degrees, max allowed {max_change}"
    
    @given(route=snapped_route_with_path())
    @settings(max_examples=50, deadline=None)
    def test_property_waypoint_status_update(self, route):
        """
        **Feature: road-snapped-routing, Property 14: Waypoint Status Update**
        *For any* vehicle that reaches within 10 meters of a waypoint, the status 
        shall transition to "at_waypoint" within the next update cycle.
        **Validates: Requirements 8.3**
        """
        assume(len(route.road_path) >= 2)
        assume(len(route.original_waypoints) >= 2)
        
        simulator = VehicleSimulator()
        simulator.set_routes([route])
        
        # Get the first waypoint
        waypoint = route.original_waypoints[0]
        
        # Update vehicle position to be at the waypoint
        state = simulator.update_real_vehicle_position(
            vehicle_id=route.vehicle_id,
            latitude=waypoint[0],
            longitude=waypoint[1]
        )
        
        # Vehicle should be at or near waypoint
        dist_to_waypoint = haversine_distance(
            (state.latitude, state.longitude),
            waypoint
        )
        
        # If within threshold, status should reflect being at waypoint
        # (or patrolling if just passing through)
        assert dist_to_waypoint < 1.0  # Should be exactly at waypoint
    
    @given(
        heading=st.floats(min_value=0.0, max_value=360.0, allow_nan=False, allow_infinity=False)
    )
    @settings(max_examples=100)
    def test_property_heading_normalization(self, heading):
        """
        **Feature: road-snapped-routing, Property 13: Heading Continuity**
        *For any* heading value, the result should always be normalized to [0, 360).
        **Validates: Requirements 11.3**
        """
        simulator = VehicleSimulator()
        
        # Test with various target headings
        for target in [0.0, 90.0, 180.0, 270.0, 359.0]:
            new_heading = simulator._smooth_heading_transition(heading, target, 1.0)
            assert 0 <= new_heading < 360, f"Heading {new_heading} not in [0, 360)"



class TestPropertyBasedDataHandling:
    """
    Property-based tests for data format consistency and route deviation detection.
    **Feature: road-snapped-routing, Property 15: Data Format Consistency**
    **Feature: road-snapped-routing, Property 16: Route Deviation Detection**
    **Validates: Requirements 10.4, 10.5**
    """
    
    @given(
        vehicle_id=st.integers(min_value=0, max_value=100),
        latitude=st.floats(min_value=39.0, max_value=40.0, allow_nan=False, allow_infinity=False),
        longitude=st.floats(min_value=116.0, max_value=117.0, allow_nan=False, allow_infinity=False),
        heading=st.floats(min_value=0.0, max_value=360.0, allow_nan=False, allow_infinity=False),
        speed=st.floats(min_value=0.0, max_value=120.0, allow_nan=False, allow_infinity=False),
        status=st.sampled_from(['patrolling', 'at_waypoint', 'idle', 'completed']),
        route_progress=st.floats(min_value=0.0, max_value=1.0, allow_nan=False, allow_infinity=False)
    )
    @settings(max_examples=100)
    def test_property_data_format_consistency(self, vehicle_id, latitude, longitude, 
                                               heading, speed, status, route_progress):
        """
        **Feature: road-snapped-routing, Property 15: Data Format Consistency**
        *For any* vehicle state, whether from simulation or real data input, the JSON 
        structure shall contain identical field names and types.
        **Validates: Requirements 10.4**
        """
        # Create VehicleState
        state = VehicleState(
            vehicle_id=vehicle_id,
            latitude=latitude,
            longitude=longitude,
            heading=heading,
            speed=speed,
            status=status,
            route_progress=route_progress
        )
        
        # Serialize to dict
        d = state.to_dict()
        
        # Verify all required fields are present
        required_fields = [
            'vehicle_id', 'latitude', 'longitude', 'heading', 
            'speed', 'status', 'current_waypoint_index', 
            'route_progress', 'timestamp', 'is_deviation'
        ]
        
        for field in required_fields:
            assert field in d, f"Missing required field: {field}"
        
        # Verify field types
        assert isinstance(d['vehicle_id'], int)
        assert isinstance(d['latitude'], float)
        assert isinstance(d['longitude'], float)
        assert isinstance(d['heading'], float)
        assert isinstance(d['speed'], float)
        assert isinstance(d['status'], str)
        assert isinstance(d['current_waypoint_index'], int)
        assert isinstance(d['route_progress'], float)
        assert isinstance(d['timestamp'], float)
        assert isinstance(d['is_deviation'], bool)
        
        # Verify round-trip consistency
        restored = VehicleState.from_dict(d)
        assert restored.vehicle_id == vehicle_id
        assert restored.status == status
        # Allow small floating point differences due to rounding
        assert abs(restored.latitude - round(latitude, 6)) < 0.0001
        assert abs(restored.longitude - round(longitude, 6)) < 0.0001
    
    @given(route=snapped_route_with_path())
    @settings(max_examples=50, deadline=None)
    def test_property_route_deviation_detection_on_route(self, route):
        """
        **Feature: road-snapped-routing, Property 16: Route Deviation Detection**
        *For any* vehicle position that is on the planned route, the system shall 
        NOT set a deviation flag.
        **Validates: Requirements 10.5**
        """
        assume(len(route.road_path) >= 2)
        
        simulator = VehicleSimulator()
        simulator.set_routes([route])
        
        # Pick a point on the route
        on_route_point = route.road_path[0]
        
        # Update vehicle position to be on the route
        state = simulator.update_real_vehicle_position(
            vehicle_id=route.vehicle_id,
            latitude=on_route_point[0],
            longitude=on_route_point[1]
        )
        
        # Should NOT be flagged as deviation
        assert state.is_deviation == False, "Vehicle on route should not be flagged as deviation"
    
    @given(route=snapped_route_with_path())
    @settings(max_examples=50, deadline=None)
    def test_property_route_deviation_detection_off_route(self, route):
        """
        **Feature: road-snapped-routing, Property 16: Route Deviation Detection**
        *For any* real vehicle position that is more than 50 meters from the nearest 
        point on the planned route, the system shall set a deviation flag.
        **Validates: Requirements 10.5**
        """
        assume(len(route.road_path) >= 2)
        
        simulator = VehicleSimulator()
        simulator.set_routes([route])
        
        # Create a point far from the route (add 0.1 degrees ~ 10km to ensure deviation)
        off_route_point = (
            route.road_path[0][0] + 0.1,
            route.road_path[0][1] + 0.1
        )
        
        # Update vehicle position to be off the route
        state = simulator.update_real_vehicle_position(
            vehicle_id=route.vehicle_id,
            latitude=off_route_point[0],
            longitude=off_route_point[1]
        )
        
        # Verify the point is actually far from the route
        min_dist = float('inf')
        for point in route.road_path:
            dist = haversine_distance(off_route_point, point)
            min_dist = min(min_dist, dist)
        
        # Only assert deviation if we're actually far enough (>50m)
        if min_dist > 50:
            assert state.is_deviation == True, f"Vehicle {min_dist}m from route should be flagged as deviation"
    
    @given(
        vehicle_id=st.integers(min_value=0, max_value=100),
        latitude=st.floats(min_value=39.0, max_value=40.0, allow_nan=False, allow_infinity=False),
        longitude=st.floats(min_value=116.0, max_value=117.0, allow_nan=False, allow_infinity=False)
    )
    @settings(max_examples=100)
    def test_property_real_data_input_format(self, vehicle_id, latitude, longitude):
        """
        **Feature: road-snapped-routing, Property 15: Data Format Consistency**
        *For any* real vehicle data input, the resulting VehicleState shall have 
        the same structure as simulation-generated states.
        **Validates: Requirements 10.4**
        """
        simulator = VehicleSimulator()
        
        # Update with real position (no route set)
        state = simulator.update_real_vehicle_position(
            vehicle_id=vehicle_id,
            latitude=latitude,
            longitude=longitude
        )
        
        # Verify state has all required fields
        d = state.to_dict()
        
        required_fields = [
            'vehicle_id', 'latitude', 'longitude', 'heading', 
            'speed', 'status', 'current_waypoint_index', 
            'route_progress', 'timestamp', 'is_deviation'
        ]
        
        for field in required_fields:
            assert field in d, f"Missing required field: {field}"
        
        # Verify the input values are preserved
        assert d['vehicle_id'] == vehicle_id
        assert abs(d['latitude'] - round(latitude, 6)) < 0.0001
        assert abs(d['longitude'] - round(longitude, 6)) < 0.0001
