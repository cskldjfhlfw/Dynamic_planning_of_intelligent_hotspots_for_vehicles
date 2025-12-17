"""
Crime Data Generator Module
Generates simulated crime data within specified geographic bounds.
"""

import random
import math
from datetime import datetime, timedelta
from typing import List, Optional, Tuple

from models import CrimeRecord, BoundingBox


class CrimeDataGenerator:
    """
    Generator for simulated crime data.
    
    Creates realistic crime records with configurable parameters
    for testing and demonstration purposes.
    """
    
    # Crime types with default probability weights
    CRIME_TYPES = [
        ("theft", 0.35),        # 盗窃
        ("robbery", 0.15),      # 抢劫
        ("fraud", 0.20),        # 诈骗
        ("assault", 0.10),      # 袭击
        ("vandalism", 0.12),    # 破坏公物
        ("burglary", 0.08)      # 入室盗窃
    ]
    
    # Severity ranges by crime type
    SEVERITY_RANGES = {
        "theft": (1, 3),
        "robbery": (3, 5),
        "fraud": (2, 4),
        "assault": (3, 5),
        "vandalism": (1, 2),
        "burglary": (2, 4)
    }
    
    # Earth radius in meters (for offset calculations)
    EARTH_RADIUS_METERS = 6371000
    
    def __init__(self, seed: Optional[int] = None):
        """
        Initialize the generator with optional random seed.
        
        Args:
            seed: Random seed for reproducible results
        """
        self.rng = random.Random(seed)
        
        # Pre-calculate cumulative weights for crime type selection
        self._crime_types = [ct[0] for ct in self.CRIME_TYPES]
        self._weights = [ct[1] for ct in self.CRIME_TYPES]
    
    def generate_records(
        self,
        count: int,
        bounds: BoundingBox,
        time_start: datetime,
        time_end: datetime,
        max_offset_meters: float = 100.0
    ) -> List[CrimeRecord]:
        """
        Generate specified number of crime records.
        
        Args:
            count: Number of records to generate
            bounds: Geographic bounding box for coordinates
            time_start: Start of time range for timestamps
            time_end: End of time range for timestamps
            max_offset_meters: Maximum offset distance in meters
            
        Returns:
            List of generated CrimeRecord objects
        """
        records = []
        
        for _ in range(count):
            # Generate original coordinates within bounds
            original_lat, original_lon = self._generate_coordinates(bounds)
            
            # Apply random offset for privacy protection
            offset_lat, offset_lon = self._apply_offset(
                original_lat, original_lon, max_offset_meters
            )
            
            # Select crime type based on weights
            crime_type = self._select_crime_type()
            
            # Generate timestamp within range
            timestamp = self._generate_timestamp(time_start, time_end)
            
            # Generate severity based on crime type
            severity = self._generate_severity(crime_type)
            
            record = CrimeRecord(
                original_lat=original_lat,
                original_lon=original_lon,
                offset_lat=offset_lat,
                offset_lon=offset_lon,
                crime_type=crime_type,
                timestamp=timestamp,
                severity=severity
            )
            records.append(record)
        
        return records
    
    def _generate_coordinates(self, bounds: BoundingBox) -> Tuple[float, float]:
        """
        Generate random coordinates within the bounding box.
        
        Args:
            bounds: Geographic bounding box
            
        Returns:
            Tuple of (latitude, longitude)
        """
        lat = self.rng.uniform(bounds.min_lat, bounds.max_lat)
        lon = self.rng.uniform(bounds.min_lon, bounds.max_lon)
        return lat, lon
    
    def _apply_offset(
        self,
        lat: float,
        lon: float,
        max_meters: float
    ) -> Tuple[float, float]:
        """
        Apply random offset to coordinates within max distance.
        
        Uses a uniform distribution within a circle of radius max_meters.
        
        Args:
            lat: Original latitude
            lon: Original longitude
            max_meters: Maximum offset distance in meters
            
        Returns:
            Tuple of (offset_latitude, offset_longitude)
        """
        # Generate random distance and angle
        # Use sqrt for uniform distribution within circle
        distance = self.rng.uniform(0, max_meters)
        angle = self.rng.uniform(0, 2 * math.pi)
        
        # Convert distance to degrees
        # Latitude: 1 degree ≈ 111,000 meters
        lat_offset = (distance * math.cos(angle)) / 111000
        
        # Longitude: varies with latitude
        # 1 degree ≈ 111,000 * cos(latitude) meters
        lon_offset = (distance * math.sin(angle)) / (111000 * math.cos(math.radians(lat)))
        
        return lat + lat_offset, lon + lon_offset
    
    def _select_crime_type(self) -> str:
        """
        Select a crime type based on configured weights.
        
        Returns:
            Selected crime type string
        """
        return self.rng.choices(self._crime_types, weights=self._weights, k=1)[0]
    
    def _generate_timestamp(
        self,
        start: datetime,
        end: datetime
    ) -> datetime:
        """
        Generate a random timestamp within the given range.
        
        Args:
            start: Start datetime (inclusive)
            end: End datetime (inclusive)
            
        Returns:
            Random datetime within range
        """
        delta = end - start
        random_seconds = self.rng.uniform(0, delta.total_seconds())
        return start + timedelta(seconds=random_seconds)
    
    def _generate_severity(self, crime_type: str) -> int:
        """
        Generate severity level based on crime type.
        
        Args:
            crime_type: Type of crime
            
        Returns:
            Severity level from 1 to 5
        """
        min_sev, max_sev = self.SEVERITY_RANGES.get(crime_type, (1, 5))
        return self.rng.randint(min_sev, max_sev)
    
    def calculate_offset_distance(
        self,
        lat1: float,
        lon1: float,
        lat2: float,
        lon2: float
    ) -> float:
        """
        Calculate distance between two coordinates using Haversine formula.
        
        Args:
            lat1, lon1: First coordinate
            lat2, lon2: Second coordinate
            
        Returns:
            Distance in meters
        """
        lat1_rad = math.radians(lat1)
        lat2_rad = math.radians(lat2)
        delta_lat = math.radians(lat2 - lat1)
        delta_lon = math.radians(lon2 - lon1)
        
        a = (math.sin(delta_lat / 2) ** 2 +
             math.cos(lat1_rad) * math.cos(lat2_rad) *
             math.sin(delta_lon / 2) ** 2)
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        
        return self.EARTH_RADIUS_METERS * c
    
    @classmethod
    def get_valid_crime_types(cls) -> List[str]:
        """
        Get list of valid crime types.
        
        Returns:
            List of crime type strings
        """
        return [ct[0] for ct in cls.CRIME_TYPES]
