"""
Clustering Service Module
Performs spatial clustering analysis on crime data to identify hotspots.
"""

import math
from typing import List, Optional
import numpy as np
from sklearn.cluster import DBSCAN

from models import CrimeRecord, ClusterResult


class ClusteringService:
    """
    Service for crime hotspot clustering analysis.
    
    Uses DBSCAN algorithm for density-based spatial clustering,
    which is well-suited for identifying crime hotspots.
    """
    
    # Approximate meters per degree at mid-latitudes
    METERS_PER_DEGREE = 111000
    
    def __init__(self, eps: float = 0.01, min_samples: int = 5):
        """
        Initialize clustering service with DBSCAN parameters.
        
        Args:
            eps: Maximum distance between points in a cluster (in degrees).
                 Default 0.01 ≈ 1.1km at mid-latitudes.
            min_samples: Minimum number of points to form a cluster.
        """
        self.eps = eps
        self.min_samples = min_samples
    
    def analyze_hotspots(
        self,
        records: List[CrimeRecord]
    ) -> List[ClusterResult]:
        """
        Perform hotspot clustering analysis on crime records.
        
        Uses offset coordinates (not original) for privacy protection.
        
        Args:
            records: List of crime records to analyze
            
        Returns:
            List of ClusterResult objects representing hotspots
        """
        if len(records) < self.min_samples:
            return []
        
        # Extract offset coordinates for clustering
        coordinates = np.array([
            [r.offset_lat, r.offset_lon] for r in records
        ])
        
        # Perform DBSCAN clustering
        clustering = DBSCAN(
            eps=self.eps,
            min_samples=self.min_samples,
            metric='euclidean'
        ).fit(coordinates)
        
        labels = clustering.labels_
        
        # Calculate cluster statistics
        return self._calculate_cluster_stats(coordinates, labels)
    
    def _calculate_cluster_stats(
        self,
        points: np.ndarray,
        labels: np.ndarray
    ) -> List[ClusterResult]:
        """
        Calculate statistics for each cluster.
        
        Args:
            points: Array of (lat, lon) coordinates
            labels: Cluster labels from DBSCAN (-1 = noise)
            
        Returns:
            List of ClusterResult objects
        """
        results = []
        unique_labels = set(labels)
        
        for label in unique_labels:
            # Skip noise points (label = -1)
            if label == -1:
                continue
            
            # Get points in this cluster
            mask = labels == label
            cluster_points = points[mask]
            
            # Calculate center (centroid)
            center_lat = float(np.mean(cluster_points[:, 0]))
            center_lon = float(np.mean(cluster_points[:, 1]))
            
            # Calculate radius (max distance from center)
            distances = np.sqrt(
                (cluster_points[:, 0] - center_lat) ** 2 +
                (cluster_points[:, 1] - center_lon) ** 2
            )
            radius = float(np.max(distances))
            
            # Calculate density (points per square degree)
            crime_count = len(cluster_points)
            area = math.pi * radius ** 2 if radius > 0 else 1e-10
            density = crime_count / area
            
            result = ClusterResult(
                cluster_id=int(label),
                center_lat=center_lat,
                center_lon=center_lon,
                crime_count=crime_count,
                radius=radius,
                density=density
            )
            results.append(result)
        
        # Sort by crime count (descending)
        results.sort(key=lambda x: x.crime_count, reverse=True)
        
        return results
    
    def get_cluster_points(
        self,
        records: List[CrimeRecord],
        cluster_id: int
    ) -> List[CrimeRecord]:
        """
        Get all crime records belonging to a specific cluster.
        
        Args:
            records: List of all crime records
            cluster_id: ID of the cluster to retrieve
            
        Returns:
            List of CrimeRecord objects in the cluster
        """
        if len(records) < self.min_samples:
            return []
        
        coordinates = np.array([
            [r.offset_lat, r.offset_lon] for r in records
        ])
        
        clustering = DBSCAN(
            eps=self.eps,
            min_samples=self.min_samples,
            metric='euclidean'
        ).fit(coordinates)
        
        labels = clustering.labels_
        
        return [
            records[i] for i, label in enumerate(labels)
            if label == cluster_id
        ]
    
    def radius_to_meters(self, radius_degrees: float, latitude: float) -> float:
        """
        Convert radius from degrees to meters.
        
        Args:
            radius_degrees: Radius in degrees
            latitude: Reference latitude for conversion
            
        Returns:
            Radius in meters
        """
        # Average of lat and lon conversion factors
        lat_meters = radius_degrees * self.METERS_PER_DEGREE
        lon_meters = radius_degrees * self.METERS_PER_DEGREE * math.cos(math.radians(latitude))
        return (lat_meters + lon_meters) / 2
