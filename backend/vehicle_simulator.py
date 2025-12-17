"""
Vehicle Simulator Module
Simulates patrol vehicle movement along road-snapped routes.

This module provides:
1. Position interpolation along road paths
2. Heading calculation with smooth transitions
3. Waypoint detection and status updates
4. Route completion handling

Position Interpolation:
    Given a path P = [p₀, p₁, ..., pₙ] and progress t ∈ [0, 1]:
    1. Calculate cumulative distances: D = [0, d₀₁, d₀₁+d₁₂, ...]
    2. Find segment i where D[i] ≤ t*D[n] < D[i+1]
    3. Local progress: s = (t*D[n] - D[i]) / (D[i+1] - D[i])
    4. Position: p = p[i] + s * (p[i+1] - p[i])
"""

import time
import threading
from dataclasses import dataclass
from typing import List, Dict, Tuple, Optional, Callable
from enum import Enum

from models import VehicleState
from road_snapper import SnappedRoute
from geo_utils import haversine_distance, calculate_bearing


class SimulationMode(Enum):
    """Simulation mode enumeration."""
    STOPPED = "stopped"
    RUNNING = "running"
    PAUSED = "paused"


class VehicleStatus(Enum):
    """Vehicle status enumeration."""
    IDLE = "idle"
    PATROLLING = "patrolling"
    AT_WAYPOINT = "at_waypoint"
    COMPLETED = "completed"


@dataclass
class SimulationConfig:
    """Configuration for vehicle simulation."""
    speed_kmh: float = 40.0          # Default speed in km/h
    update_interval: float = 1.0      # Update interval in seconds
    waypoint_dwell_time: float = 5.0  # Time to pause at waypoints (seconds)
    loop_route: bool = True           # Whether to loop route on completion
    max_turn_rate: float = 45.0       # Maximum heading change per second (degrees)
    waypoint_threshold: float = 10.0  # Distance to consider waypoint reached (meters)


class VehicleSimulator:
    """
    Simulates patrol vehicle movement along road-snapped routes.
    
    This class handles:
    - Position interpolation along road paths
    - Heading calculation with smooth transitions
    - Waypoint detection and status updates
    - Route completion and looping
    """
    
    def __init__(self, config: Optional[SimulationConfig] = None):
        """
        Initialize vehicle simulator.
        
        Args:
            config: Simulation configuration, uses defaults if None
        """
        self.config = config or SimulationConfig()
        self._routes: Dict[int, SnappedRoute] = {}
        self._states: Dict[int, VehicleState] = {}
        self._path_data: Dict[int, dict] = {}  # Precomputed path data
        self._mode = SimulationMode.STOPPED
        self._lock = threading.Lock()
        self._update_callback: Optional[Callable[[List[VehicleState]], None]] = None
        self._simulation_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
    
    def set_routes(self, routes: List[SnappedRoute]) -> None:
        """
        Set the routes for simulation.
        
        Args:
            routes: List of snapped routes, one per vehicle
        """
        with self._lock:
            self._routes.clear()
            self._states.clear()
            self._path_data.clear()
            
            for route in routes:
                self._routes[route.vehicle_id] = route
                self._precompute_path_data(route)
                self._init_vehicle_state(route.vehicle_id)
    
    def _precompute_path_data(self, route: SnappedRoute) -> None:
        """
        Precompute path data for efficient interpolation.
        
        Calculates cumulative distances along the path for O(1) position lookup.
        """
        if not route.road_path:
            self._path_data[route.vehicle_id] = {
                'cumulative_distances': [0.0],
                'total_distance': 0.0,
                'waypoint_indices': []
            }
            return
        
        # Calculate cumulative distances
        cumulative = [0.0]
        for i in range(len(route.road_path) - 1):
            dist = haversine_distance(route.road_path[i], route.road_path[i + 1])
            cumulative.append(cumulative[-1] + dist)
        
        # Find indices of original waypoints in road_path
        waypoint_indices = []
        for wp in route.original_waypoints:
            min_dist = float('inf')
            min_idx = 0
            for i, coord in enumerate(route.road_path):
                dist = haversine_distance(wp, coord)
                if dist < min_dist:
                    min_dist = dist
                    min_idx = i
            waypoint_indices.append(min_idx)
        
        self._path_data[route.vehicle_id] = {
            'cumulative_distances': cumulative,
            'total_distance': cumulative[-1] if cumulative else 0.0,
            'waypoint_indices': waypoint_indices
        }
    
    def _init_vehicle_state(self, vehicle_id: int) -> None:
        """Initialize vehicle state at the start of its route."""
        route = self._routes.get(vehicle_id)
        if not route or not route.road_path:
            self._states[vehicle_id] = VehicleState(
                vehicle_id=vehicle_id,
                latitude=0.0,
                longitude=0.0,
                heading=0.0,
                speed=0.0,
                status=VehicleStatus.IDLE.value,
                timestamp=time.time()
            )
            return
        
        start_pos = route.road_path[0]
        initial_heading = 0.0
        if len(route.road_path) > 1:
            initial_heading = calculate_bearing(route.road_path[0], route.road_path[1])
        
        self._states[vehicle_id] = VehicleState(
            vehicle_id=vehicle_id,
            latitude=start_pos[0],
            longitude=start_pos[1],
            heading=initial_heading,
            speed=0.0,
            status=VehicleStatus.IDLE.value,
            current_waypoint_index=0,
            route_progress=0.0,
            timestamp=time.time()
        )
    
    def start(self, speed_kmh: Optional[float] = None) -> None:
        """
        Start the simulation.
        
        Args:
            speed_kmh: Override speed in km/h, uses config default if None
        """
        if speed_kmh is not None:
            self.config.speed_kmh = max(10.0, min(120.0, speed_kmh))
        
        with self._lock:
            if self._mode == SimulationMode.RUNNING:
                return
            
            self._mode = SimulationMode.RUNNING
            self._stop_event.clear()
            
            # Update all vehicle statuses
            for state in self._states.values():
                if state.status == VehicleStatus.IDLE.value:
                    state.status = VehicleStatus.PATROLLING.value
                    state.speed = self.config.speed_kmh
        
        # Start simulation thread
        self._simulation_thread = threading.Thread(target=self._simulation_loop, daemon=True)
        self._simulation_thread.start()
    
    def stop(self) -> None:
        """Stop the simulation."""
        self._stop_event.set()
        self._mode = SimulationMode.STOPPED
        
        if self._simulation_thread:
            self._simulation_thread.join(timeout=2.0)
            self._simulation_thread = None
        
        with self._lock:
            for state in self._states.values():
                state.speed = 0.0
    
    def pause(self) -> None:
        """Pause the simulation."""
        with self._lock:
            if self._mode == SimulationMode.RUNNING:
                self._mode = SimulationMode.PAUSED
                for state in self._states.values():
                    state.speed = 0.0
    
    def resume(self) -> None:
        """Resume a paused simulation."""
        with self._lock:
            if self._mode == SimulationMode.PAUSED:
                self._mode = SimulationMode.RUNNING
                for state in self._states.values():
                    if state.status == VehicleStatus.PATROLLING.value:
                        state.speed = self.config.speed_kmh
    
    def set_update_callback(self, callback: Callable[[List[VehicleState]], None]) -> None:
        """
        Set callback function for vehicle state updates.
        
        Args:
            callback: Function called with list of VehicleState on each update
        """
        self._update_callback = callback
    
    def get_vehicle_states(self) -> List[VehicleState]:
        """Get current states of all vehicles."""
        with self._lock:
            return list(self._states.values())
    
    def get_vehicle_state(self, vehicle_id: int) -> Optional[VehicleState]:
        """Get state of a specific vehicle."""
        with self._lock:
            return self._states.get(vehicle_id)
    
    def get_mode(self) -> SimulationMode:
        """Get current simulation mode."""
        return self._mode
    
    def _simulation_loop(self) -> None:
        """Main simulation loop running in background thread."""
        last_update = time.time()
        
        while not self._stop_event.is_set():
            current_time = time.time()
            delta_time = current_time - last_update
            last_update = current_time
            
            if self._mode == SimulationMode.RUNNING:
                with self._lock:
                    states = self._update_all_vehicles(delta_time)
                
                # Call update callback
                if self._update_callback and states:
                    try:
                        self._update_callback(states)
                    except Exception:
                        pass  # Don't let callback errors stop simulation
            
            # Sleep for update interval
            time.sleep(self.config.update_interval)
    
    def _update_all_vehicles(self, delta_time: float) -> List[VehicleState]:
        """
        Update all vehicle positions.
        
        Args:
            delta_time: Time elapsed since last update (seconds)
            
        Returns:
            List of updated vehicle states
        """
        updated_states = []
        
        for vehicle_id, state in self._states.items():
            if state.status in [VehicleStatus.IDLE.value, VehicleStatus.COMPLETED.value]:
                continue
            
            route = self._routes.get(vehicle_id)
            path_data = self._path_data.get(vehicle_id)
            
            if not route or not path_data or path_data['total_distance'] == 0:
                continue
            
            # Calculate distance traveled
            speed_mps = self.config.speed_kmh * 1000 / 3600  # Convert to m/s
            distance_traveled = speed_mps * delta_time
            
            # Update progress
            progress_delta = distance_traveled / path_data['total_distance']
            new_progress = state.route_progress + progress_delta
            
            # Handle route completion
            if new_progress >= 1.0:
                if self.config.loop_route:
                    new_progress = new_progress % 1.0
                    state.current_waypoint_index = 0
                else:
                    new_progress = 1.0
                    state.status = VehicleStatus.COMPLETED.value
                    state.speed = 0.0
            
            state.route_progress = new_progress
            
            # Interpolate position
            new_pos, new_heading = self._interpolate_position(
                route.road_path,
                path_data['cumulative_distances'],
                new_progress,
                state.heading
            )
            
            # Apply smooth heading transition
            new_heading = self._smooth_heading_transition(
                state.heading, new_heading, delta_time
            )
            
            state.latitude = new_pos[0]
            state.longitude = new_pos[1]
            state.heading = new_heading
            state.timestamp = time.time()
            
            # Check waypoint arrival
            self._check_waypoint_arrival(state, route, path_data)
            
            updated_states.append(state)
        
        return updated_states
    
    def _interpolate_position(
        self,
        path: List[Tuple[float, float]],
        cumulative_distances: List[float],
        progress: float,
        current_heading: float
    ) -> Tuple[Tuple[float, float], float]:
        """
        Interpolate position along path based on progress.
        
        Args:
            path: List of (lat, lon) coordinates
            cumulative_distances: Precomputed cumulative distances
            progress: Progress along path [0, 1]
            current_heading: Current heading for fallback
            
        Returns:
            Tuple of ((lat, lon), heading)
        """
        if not path or len(path) < 2:
            return (path[0] if path else (0, 0)), current_heading
        
        total_distance = cumulative_distances[-1]
        target_distance = progress * total_distance
        
        # Find segment containing target distance
        segment_idx = 0
        for i in range(len(cumulative_distances) - 1):
            if cumulative_distances[i] <= target_distance < cumulative_distances[i + 1]:
                segment_idx = i
                break
        else:
            segment_idx = len(path) - 2
        
        # Calculate local progress within segment
        segment_start_dist = cumulative_distances[segment_idx]
        segment_end_dist = cumulative_distances[segment_idx + 1]
        segment_length = segment_end_dist - segment_start_dist
        
        if segment_length > 0:
            local_progress = (target_distance - segment_start_dist) / segment_length
        else:
            local_progress = 0.0
        
        local_progress = max(0.0, min(1.0, local_progress))
        
        # Interpolate position
        p1 = path[segment_idx]
        p2 = path[segment_idx + 1]
        
        lat = p1[0] + local_progress * (p2[0] - p1[0])
        lon = p1[1] + local_progress * (p2[1] - p1[1])
        
        # Calculate heading toward next point
        heading = calculate_bearing(p1, p2)
        
        return (lat, lon), heading
    
    def _smooth_heading_transition(
        self,
        current_heading: float,
        target_heading: float,
        delta_time: float
    ) -> float:
        """
        Apply smooth heading transition with maximum turn rate.
        
        Args:
            current_heading: Current heading in degrees
            target_heading: Target heading in degrees
            delta_time: Time elapsed in seconds
            
        Returns:
            New heading in degrees
        """
        # Calculate shortest angular difference
        diff = target_heading - current_heading
        
        # Normalize to [-180, 180]
        while diff > 180:
            diff -= 360
        while diff < -180:
            diff += 360
        
        # Apply maximum turn rate
        max_change = self.config.max_turn_rate * delta_time
        
        if abs(diff) <= max_change:
            new_heading = target_heading
        elif diff > 0:
            new_heading = current_heading + max_change
        else:
            new_heading = current_heading - max_change
        
        # Normalize to [0, 360)
        return (new_heading + 360) % 360
    
    def _check_waypoint_arrival(
        self,
        state: VehicleState,
        route: SnappedRoute,
        path_data: dict
    ) -> None:
        """
        Check if vehicle has arrived at a waypoint.
        
        Args:
            state: Current vehicle state
            route: Vehicle's route
            path_data: Precomputed path data
        """
        if state.current_waypoint_index >= len(route.original_waypoints):
            return
        
        current_wp = route.original_waypoints[state.current_waypoint_index]
        current_pos = (state.latitude, state.longitude)
        
        distance = haversine_distance(current_pos, current_wp)
        
        if distance < self.config.waypoint_threshold:
            state.status = VehicleStatus.AT_WAYPOINT.value
            state.current_waypoint_index += 1
            
            # After dwell time, resume patrolling (handled by status check)
            # For simplicity, immediately resume
            if state.current_waypoint_index < len(route.original_waypoints):
                state.status = VehicleStatus.PATROLLING.value
    
    def update_real_vehicle_position(
        self,
        vehicle_id: int,
        latitude: float,
        longitude: float,
        heading: Optional[float] = None,
        speed: Optional[float] = None
    ) -> Optional[VehicleState]:
        """
        Update vehicle position from real data source.
        
        Args:
            vehicle_id: Vehicle identifier
            latitude: Current latitude
            longitude: Current longitude
            heading: Current heading (optional)
            speed: Current speed in km/h (optional)
            
        Returns:
            Updated VehicleState or None if vehicle not found
        """
        with self._lock:
            state = self._states.get(vehicle_id)
            if not state:
                # Create new state for unknown vehicle
                state = VehicleState(
                    vehicle_id=vehicle_id,
                    latitude=latitude,
                    longitude=longitude,
                    heading=heading or 0.0,
                    speed=speed or 0.0,
                    status=VehicleStatus.PATROLLING.value,
                    timestamp=time.time()
                )
                self._states[vehicle_id] = state
            else:
                state.latitude = latitude
                state.longitude = longitude
                if heading is not None:
                    state.heading = heading
                if speed is not None:
                    state.speed = speed
                state.timestamp = time.time()
            
            # Check for route deviation
            route = self._routes.get(vehicle_id)
            if route and route.road_path:
                min_dist = self._distance_to_route(
                    (latitude, longitude), route.road_path
                )
                state.is_deviation = min_dist > 50.0  # 50m threshold
            
            return state
    
    def _distance_to_route(
        self,
        position: Tuple[float, float],
        path: List[Tuple[float, float]]
    ) -> float:
        """
        Calculate minimum distance from position to route path.
        
        Args:
            position: (lat, lon) position
            path: List of path coordinates
            
        Returns:
            Minimum distance in meters
        """
        if not path:
            return float('inf')
        
        min_dist = float('inf')
        for coord in path:
            dist = haversine_distance(position, coord)
            min_dist = min(min_dist, dist)
        
        return min_dist
