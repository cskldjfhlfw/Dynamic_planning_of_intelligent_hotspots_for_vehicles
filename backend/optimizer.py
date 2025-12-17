"""
Route Optimizer Module
Multi-agent patrol route optimization using VRP (Vehicle Routing Problem).

This module implements:
1. VRP for initial route generation using nearest-neighbor heuristic
2. 2-opt local search for route improvement
3. Road-snapped route optimization

Mathematical Formulation:
========================

VRP Objective Function:
    minimize Σᵢ Σⱼ Σₖ cᵢⱼ * xᵢⱼₖ
    
    where:
    - cᵢⱼ = distance/cost from node i to node j
    - xᵢⱼₖ = 1 if vehicle k travels from i to j, 0 otherwise

Constraints:
    1. Each hotspot visited exactly once: Σₖ Σᵢ xᵢⱼₖ = 1, ∀j ∈ Hotspots
    2. Flow conservation: Σᵢ xᵢⱼₖ = Σᵢ xⱼᵢₖ, ∀j, ∀k
    3. Vehicle capacity: Σⱼ dⱼ * Σᵢ xᵢⱼₖ ≤ Qₖ, ∀k

Note: Reinforcement Learning optimization is planned for future implementation.
      See docs/算法技术说明文档.md for the planned RL architecture.
"""

import math
from dataclasses import dataclass
from typing import List, Dict, Tuple, Optional
import numpy as np

from models import ClusterResult, PatrolRoute
from geo_utils import haversine_distance


@dataclass
class VRPSolution:
    """Solution to Vehicle Routing Problem."""
    routes: List[List[int]]  # List of routes, each route is list of node indices
    total_distance: float
    vehicle_distances: List[float]


class RouteOptimizer:
    """
    Multi-agent patrol route optimizer using VRP.
    
    Uses nearest-neighbor heuristic with 2-opt improvement
    for optimal patrol coverage of crime hotspots.
    """
    
    def __init__(self, num_vehicles: int = 3):
        """
        Initialize optimizer.
        
        Args:
            num_vehicles: Number of patrol vehicles
        """
        self.num_vehicles = num_vehicles
        self.road_network = None
        self._distance_matrix: Optional[np.ndarray] = None
        self._hotspots: Optional[List[ClusterResult]] = None
    
    def set_road_network(self, network) -> None:
        """
        Set the preprocessed road network for route planning.
        
        Args:
            network: NetworkX Graph from RoadNetworkPreprocessor
        """
        self.road_network = network
    
    def optimize_routes_vrp(
        self,
        hotspots: List[ClusterResult],
        depot: Tuple[float, float]
    ) -> List[PatrolRoute]:
        """
        Generate optimized routes using VRP.
        
        Uses a greedy nearest-neighbor heuristic followed by
        2-opt local search improvement.
        
        Args:
            hotspots: List of crime hotspots to cover
            depot: (lat, lon) of patrol vehicle depot
            
        Returns:
            List of PatrolRoute objects for each vehicle
        """
        if not hotspots:
            return []
        
        self._hotspots = hotspots
        
        # Build distance matrix including depot
        self._distance_matrix = self._build_distance_matrix(hotspots, depot)
        
        # Solve VRP using nearest neighbor + 2-opt
        solution = self._solve_vrp_nearest_neighbor(len(hotspots))
        solution = self._improve_with_2opt(solution)
        
        # Convert solution to PatrolRoute objects
        return self._solution_to_routes(solution, hotspots, depot)
    
    def _build_distance_matrix(
        self,
        hotspots: List[ClusterResult],
        depot: Tuple[float, float]
    ) -> np.ndarray:
        """
        Build distance matrix between depot and all hotspots.
        
        Matrix structure:
        - Index 0: depot
        - Index 1 to n: hotspots
        
        Args:
            hotspots: List of hotspots
            depot: Depot coordinates
            
        Returns:
            (n+1) x (n+1) distance matrix
        """
        n = len(hotspots) + 1  # +1 for depot
        matrix = np.zeros((n, n))
        
        # All locations including depot
        locations = [depot] + [(h.center_lat, h.center_lon) for h in hotspots]
        
        for i in range(n):
            for j in range(n):
                if i != j:
                    matrix[i][j] = haversine_distance(
                        locations[i], locations[j]
                    )
        
        return matrix
    
    def _solve_vrp_nearest_neighbor(self, num_hotspots: int) -> VRPSolution:
        """
        Solve VRP using nearest neighbor heuristic.
        
        Algorithm:
        1. Assign hotspots to vehicles using sector-based clustering
        2. For each vehicle, build route using nearest unvisited hotspot
        
        Args:
            num_hotspots: Number of hotspots to visit
            
        Returns:
            VRPSolution with initial routes
        """
        # Assign hotspots to vehicles based on geographic clustering
        assignments = self._assign_hotspots_to_vehicles(num_hotspots)
        
        routes = []
        vehicle_distances = []
        
        for vehicle_id in range(self.num_vehicles):
            vehicle_hotspots = assignments.get(vehicle_id, [])
            
            if not vehicle_hotspots:
                routes.append([])
                vehicle_distances.append(0.0)
                continue
            
            # Build route using nearest neighbor
            route, distance = self._nearest_neighbor_route(vehicle_hotspots)
            routes.append(route)
            vehicle_distances.append(distance)
        
        total_distance = sum(vehicle_distances)
        
        return VRPSolution(
            routes=routes,
            total_distance=total_distance,
            vehicle_distances=vehicle_distances
        )
    
    def _assign_hotspots_to_vehicles(
        self,
        num_hotspots: int
    ) -> Dict[int, List[int]]:
        """
        Assign hotspots to vehicles using sector-based clustering.
        
        Divides the area into sectors based on angle from centroid,
        assigning each sector to a vehicle for balanced coverage.
        
        Args:
            num_hotspots: Number of hotspots
            
        Returns:
            Dictionary mapping vehicle_id to list of hotspot indices
        """
        if num_hotspots == 0:
            return {}
        
        assignments = {i: [] for i in range(self.num_vehicles)}
        
        if self._hotspots:
            # Calculate centroid of all hotspots
            centroid_lat = sum(h.center_lat for h in self._hotspots) / len(self._hotspots)
            centroid_lon = sum(h.center_lon for h in self._hotspots) / len(self._hotspots)
            
            # Calculate angle from centroid for each hotspot
            angles = []
            for i, h in enumerate(self._hotspots):
                angle = math.atan2(
                    h.center_lat - centroid_lat,
                    h.center_lon - centroid_lon
                )
                angles.append((angle, i))
            
            # Sort by angle
            angles.sort()
            
            # Assign to vehicles in sectors
            sector_size = len(angles) / self.num_vehicles
            for idx, (_, hotspot_idx) in enumerate(angles):
                vehicle_id = min(int(idx / sector_size), self.num_vehicles - 1)
                assignments[vehicle_id].append(hotspot_idx + 1)  # +1 for depot offset
        
        return assignments
    
    def _nearest_neighbor_route(
        self,
        hotspot_indices: List[int]
    ) -> Tuple[List[int], float]:
        """
        Build route using nearest neighbor heuristic.
        
        Args:
            hotspot_indices: List of hotspot indices to visit
            
        Returns:
            Tuple of (route as list of indices, total distance)
        """
        if not hotspot_indices:
            return [], 0.0
        
        unvisited = set(hotspot_indices)
        route = []
        current = 0  # Start at depot
        total_distance = 0.0
        
        while unvisited:
            # Find nearest unvisited hotspot
            nearest = None
            min_dist = float('inf')
            
            for hotspot in unvisited:
                dist = self._distance_matrix[current][hotspot]
                if dist < min_dist:
                    min_dist = dist
                    nearest = hotspot
            
            route.append(nearest)
            total_distance += min_dist
            current = nearest
            unvisited.remove(nearest)
        
        # Return to depot
        total_distance += self._distance_matrix[current][0]
        
        return route, total_distance
    
    def _improve_with_2opt(self, solution: VRPSolution) -> VRPSolution:
        """
        Improve solution using 2-opt local search.
        
        2-opt Algorithm:
        For each pair of edges (i,i+1) and (j,j+1):
            If reversing segment [i+1...j] reduces total distance:
                Apply the reversal
        
        Args:
            solution: Initial VRP solution
            
        Returns:
            Improved VRP solution
        """
        improved_routes = []
        improved_distances = []
        
        for route, distance in zip(solution.routes, solution.vehicle_distances):
            if len(route) < 3:
                improved_routes.append(route)
                improved_distances.append(distance)
                continue
            
            improved_route, improved_dist = self._2opt_single_route(route)
            improved_routes.append(improved_route)
            improved_distances.append(improved_dist)
        
        return VRPSolution(
            routes=improved_routes,
            total_distance=sum(improved_distances),
            vehicle_distances=improved_distances
        )
    
    def _2opt_single_route(
        self,
        route: List[int]
    ) -> Tuple[List[int], float]:
        """
        Apply 2-opt improvement to a single route.
        
        Args:
            route: List of hotspot indices
            
        Returns:
            Tuple of (improved route, new distance)
        """
        best_route = route.copy()
        improved = True
        
        while improved:
            improved = False
            best_distance = self._calculate_route_distance(best_route)
            
            for i in range(len(best_route) - 1):
                for j in range(i + 2, len(best_route)):
                    # Create new route by reversing segment
                    new_route = (
                        best_route[:i+1] +
                        best_route[i+1:j+1][::-1] +
                        best_route[j+1:]
                    )
                    
                    new_distance = self._calculate_route_distance(new_route)
                    
                    if new_distance < best_distance:
                        best_route = new_route
                        best_distance = new_distance
                        improved = True
                        break
                
                if improved:
                    break
        
        return best_route, self._calculate_route_distance(best_route)
    
    def _calculate_route_distance(self, route: List[int]) -> float:
        """
        Calculate total distance of a route including depot.
        
        Args:
            route: List of hotspot indices
            
        Returns:
            Total distance in meters
        """
        if not route:
            return 0.0
        
        distance = self._distance_matrix[0][route[0]]  # Depot to first
        
        for i in range(len(route) - 1):
            distance += self._distance_matrix[route[i]][route[i+1]]
        
        distance += self._distance_matrix[route[-1]][0]  # Last to depot
        
        return distance

    def _solution_to_routes(
        self,
        solution: VRPSolution,
        hotspots: List[ClusterResult],
        depot: Tuple[float, float]
    ) -> List[PatrolRoute]:
        """
        Convert VRP solution to PatrolRoute objects.
        
        Args:
            solution: VRP solution
            hotspots: List of hotspots
            depot: Depot coordinates
            
        Returns:
            List of PatrolRoute objects
        """
        patrol_routes = []
        
        for vehicle_id, (route, distance) in enumerate(
            zip(solution.routes, solution.vehicle_distances)
        ):
            # Build waypoints list
            waypoints = [depot]  # Start at depot
            covered_hotspots = []
            
            for hotspot_idx in route:
                # hotspot_idx is 1-indexed (0 is depot)
                h = hotspots[hotspot_idx - 1]
                waypoints.append((h.center_lat, h.center_lon))
                covered_hotspots.append(h.cluster_id if h.cluster_id is not None else hotspot_idx - 1)
            
            waypoints.append(depot)  # Return to depot
            
            # Calculate priority score based on covered crime count
            priority = sum(
                hotspots[idx - 1].crime_count
                for idx in route
            ) if route else 0
            
            patrol_routes.append(PatrolRoute(
                vehicle_id=vehicle_id,
                waypoints=waypoints,
                total_distance=distance,
                covered_hotspots=covered_hotspots,
                priority_score=float(priority)
            ))
        
        return patrol_routes
    
    def evaluate_routes(
        self,
        routes: List[PatrolRoute],
        hotspots: List[ClusterResult]
    ) -> Dict[str, float]:
        """
        Evaluate route quality with multiple metrics.
        
        Metrics:
        - coverage: Fraction of hotspots covered
        - efficiency: Inverse of total distance (normalized)
        - balance: How evenly distributed the routes are
        - total_score: Weighted combination
        
        Args:
            routes: Routes to evaluate
            hotspots: Hotspots to cover
            
        Returns:
            Dictionary with evaluation metrics
        """
        if not routes or not hotspots:
            return {
                'coverage': 0.0,
                'efficiency': 0.0,
                'balance': 0.0,
                'total_score': 0.0
            }
        
        # Coverage: fraction of hotspots covered
        all_covered = set()
        for route in routes:
            all_covered.update(route.covered_hotspots)
        coverage = len(all_covered) / len(hotspots)
        
        # Efficiency: inverse of total distance (normalized)
        total_distance = sum(r.total_distance for r in routes)
        efficiency = 1.0 / (1.0 + total_distance / 10000)
        
        # Balance: how evenly distributed the routes are
        distances = [r.total_distance for r in routes if r.total_distance > 0]
        if len(distances) > 1:
            mean_dist = sum(distances) / len(distances)
            variance = sum((d - mean_dist) ** 2 for d in distances) / len(distances)
            std_dev = math.sqrt(variance)
            # Lower std_dev = better balance
            balance = 1.0 / (1.0 + std_dev / mean_dist) if mean_dist > 0 else 0.0
        else:
            balance = 1.0
        
        # Weighted total score
        total_score = coverage * 0.5 + efficiency * 0.3 + balance * 0.2
        
        return {
            'coverage': coverage,
            'efficiency': efficiency,
            'balance': balance,
            'total_score': total_score
        }


class RoadSnappedRouteOptimizer(RouteOptimizer):
    """
    Route optimizer with road network snapping support.
    
    Extends RouteOptimizer to produce routes that follow actual roads
    instead of straight lines between waypoints.
    """
    
    def __init__(self, num_vehicles: int = 3):
        """
        Initialize road-snapped route optimizer.
        
        Args:
            num_vehicles: Number of patrol vehicles
        """
        super().__init__(num_vehicles)
        self._road_snapper = None
    
    def set_road_snapper(self, snapper) -> None:
        """
        Set the road snapper for route snapping.
        
        Args:
            snapper: RoadSnapper instance
        """
        self._road_snapper = snapper
    
    def optimize_routes_with_snapping(
        self,
        hotspots: List[ClusterResult],
        depot: Tuple[float, float]
    ) -> Tuple[List[PatrolRoute], List]:
        """
        Optimize routes and snap them to the road network.
        
        Args:
            hotspots: List of crime hotspots to cover
            depot: (lat, lon) of patrol vehicle depot
            
        Returns:
            Tuple of (PatrolRoute list, SnappedRoute list)
        """
        # Get VRP-optimized routes
        routes = self.optimize_routes_vrp(hotspots, depot)
        
        # If no road snapper, return routes without snapping
        if self._road_snapper is None:
            return routes, []
        
        # Snap each route to the road network
        snapped_routes = []
        for route in routes:
            snapped = self._road_snapper.snap_waypoints(
                waypoints=route.waypoints,
                vehicle_id=route.vehicle_id
            )
            snapped_routes.append(snapped)
            
            # Update route with road distance
            if snapped.road_distance > 0:
                route.total_distance = snapped.road_distance
        
        return routes, snapped_routes
