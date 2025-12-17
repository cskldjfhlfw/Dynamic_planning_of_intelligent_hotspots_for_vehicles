"""
Geographic Utilities Module
Common geographic calculation functions used across the application.

This module provides:
1. Haversine distance calculation
2. Bearing (heading) calculation
3. Coordinate validation and conversion
"""

import math
from typing import Tuple


# Earth radius in meters
EARTH_RADIUS = 6371000


def haversine_distance(
    coord1: Tuple[float, float],
    coord2: Tuple[float, float]
) -> float:
    """
    Calculate distance between two coordinates using Haversine formula.
    
    The Haversine formula determines the great-circle distance between
    two points on a sphere given their longitudes and latitudes.
    
    Formula:
        a = sin²(Δφ/2) + cos(φ₁) * cos(φ₂) * sin²(Δλ/2)
        c = 2 * atan2(√a, √(1-a))
        d = R * c
    
    Args:
        coord1: (lat, lon) tuple in degrees
        coord2: (lat, lon) tuple in degrees
        
    Returns:
        Distance in meters
    """
    lat1, lon1 = math.radians(coord1[0]), math.radians(coord1[1])
    lat2, lon2 = math.radians(coord2[0]), math.radians(coord2[1])
    
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    
    return EARTH_RADIUS * c


def calculate_bearing(
    coord1: Tuple[float, float],
    coord2: Tuple[float, float]
) -> float:
    """
    Calculate the bearing (heading) from coord1 to coord2.
    
    The bearing is the compass direction from the first point to the second,
    measured clockwise from north.
    
    Formula:
        θ = atan2(sin(Δλ) * cos(φ₂), 
                  cos(φ₁) * sin(φ₂) - sin(φ₁) * cos(φ₂) * cos(Δλ))
    
    Args:
        coord1: (lat, lon) starting point in degrees
        coord2: (lat, lon) ending point in degrees
        
    Returns:
        Bearing in degrees [0, 360), where 0 = North, 90 = East
    """
    lat1, lon1 = math.radians(coord1[0]), math.radians(coord1[1])
    lat2, lon2 = math.radians(coord2[0]), math.radians(coord2[1])
    
    dlon = lon2 - lon1
    
    x = math.sin(dlon) * math.cos(lat2)
    y = (math.cos(lat1) * math.sin(lat2) - 
         math.sin(lat1) * math.cos(lat2) * math.cos(dlon))
    
    bearing = math.atan2(x, y)
    bearing = math.degrees(bearing)
    
    # Normalize to [0, 360)
    return (bearing + 360) % 360


def validate_coordinates(lat: float, lon: float) -> bool:
    """
    Validate that coordinates are within valid ranges.
    
    Args:
        lat: Latitude (-90 to 90)
        lon: Longitude (-180 to 180)
        
    Returns:
        True if valid, False otherwise
    """
    return -90 <= lat <= 90 and -180 <= lon <= 180


def meters_to_degrees(meters: float, latitude: float = 0) -> float:
    """
    Convert meters to approximate degrees at a given latitude.
    
    Args:
        meters: Distance in meters
        latitude: Reference latitude for conversion
        
    Returns:
        Approximate distance in degrees
    """
    # At equator, 1 degree ≈ 111km
    # At other latitudes, longitude degrees are shorter
    lat_factor = math.cos(math.radians(latitude))
    meters_per_degree = 111000 * lat_factor
    return meters / meters_per_degree if meters_per_degree > 0 else meters / 111000


def degrees_to_meters(degrees: float, latitude: float = 0) -> float:
    """
    Convert degrees to approximate meters at a given latitude.
    
    Args:
        degrees: Distance in degrees
        latitude: Reference latitude for conversion
        
    Returns:
        Approximate distance in meters
    """
    lat_factor = math.cos(math.radians(latitude))
    meters_per_degree = 111000 * lat_factor
    return degrees * meters_per_degree
