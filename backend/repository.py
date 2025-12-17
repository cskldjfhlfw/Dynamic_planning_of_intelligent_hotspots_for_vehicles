"""
Crime Repository Module
Handles all database operations for crime records using SQLite.
"""

import sqlite3
from datetime import datetime
from typing import List, Optional, Dict, Any
from contextlib import contextmanager

from models import CrimeRecord, BoundingBox


class CrimeRepository:
    """
    Repository class for crime record database operations.
    
    Provides CRUD operations and query methods for crime data.
    """
    
    def __init__(self, db_path: str):
        """
        Initialize the repository with database path.
        
        Args:
            db_path: Path to the SQLite database file
        """
        self.db_path = db_path
    
    @contextmanager
    def _get_connection(self):
        """
        Context manager for database connections.
        Ensures proper connection handling and cleanup.
        """
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
        finally:
            conn.close()
    
    def init_db(self) -> None:
        """
        Initialize the database schema.
        Creates tables and indexes if they don't exist.
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Create crime_records table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS crime_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    original_lat REAL NOT NULL,
                    original_lon REAL NOT NULL,
                    offset_lat REAL NOT NULL,
                    offset_lon REAL NOT NULL,
                    crime_type TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    severity INTEGER NOT NULL CHECK(severity >= 1 AND severity <= 5),
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            
            # Create indexes for common queries
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_crime_type 
                ON crime_records(crime_type)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_timestamp 
                ON crime_records(timestamp)
            ''')
            cursor.execute('''
                CREATE INDEX IF NOT EXISTS idx_offset_coords 
                ON crime_records(offset_lat, offset_lon)
            ''')
            
            conn.commit()
    
    def insert_records(self, records: List[CrimeRecord]) -> int:
        """
        Batch insert crime records into the database.
        
        Args:
            records: List of CrimeRecord objects to insert
            
        Returns:
            Number of records inserted
            
        Raises:
            sqlite3.Error: If database operation fails
        """
        if not records:
            return 0
        
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            try:
                data = [
                    (
                        r.original_lat,
                        r.original_lon,
                        r.offset_lat,
                        r.offset_lon,
                        r.crime_type,
                        r.timestamp.isoformat() if isinstance(r.timestamp, datetime) else r.timestamp,
                        r.severity
                    )
                    for r in records
                ]
                
                cursor.executemany('''
                    INSERT INTO crime_records 
                    (original_lat, original_lon, offset_lat, offset_lon, 
                     crime_type, timestamp, severity)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ''', data)
                
                conn.commit()
                return len(records)
                
            except sqlite3.Error:
                conn.rollback()
                raise
    
    def get_all(self, page: int = 1, page_size: int = 100) -> List[CrimeRecord]:
        """
        Get all crime records with pagination.
        
        Args:
            page: Page number (1-indexed)
            page_size: Number of records per page
            
        Returns:
            List of CrimeRecord objects
        """
        offset = (page - 1) * page_size
        
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, original_lat, original_lon, offset_lat, offset_lon,
                       crime_type, timestamp, severity
                FROM crime_records
                ORDER BY id
                LIMIT ? OFFSET ?
            ''', (page_size, offset))
            
            return [self._row_to_record(row) for row in cursor.fetchall()]
    
    def get_by_bounds(self, bounds: BoundingBox) -> List[CrimeRecord]:
        """
        Get crime records within a geographic bounding box.
        Uses offset coordinates for filtering.
        
        Args:
            bounds: BoundingBox defining the geographic area
            
        Returns:
            List of CrimeRecord objects within bounds
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, original_lat, original_lon, offset_lat, offset_lon,
                       crime_type, timestamp, severity
                FROM crime_records
                WHERE offset_lat >= ? AND offset_lat <= ?
                  AND offset_lon >= ? AND offset_lon <= ?
                ORDER BY timestamp DESC
            ''', (bounds.min_lat, bounds.max_lat, bounds.min_lon, bounds.max_lon))
            
            return [self._row_to_record(row) for row in cursor.fetchall()]
    
    def get_by_type(self, crime_type: str) -> List[CrimeRecord]:
        """
        Get crime records by crime type.
        
        Args:
            crime_type: Type of crime to filter by
            
        Returns:
            List of CrimeRecord objects matching the type
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, original_lat, original_lon, offset_lat, offset_lon,
                       crime_type, timestamp, severity
                FROM crime_records
                WHERE crime_type = ?
                ORDER BY timestamp DESC
            ''', (crime_type,))
            
            return [self._row_to_record(row) for row in cursor.fetchall()]
    
    def get_by_time_range(self, start: datetime, end: datetime) -> List[CrimeRecord]:
        """
        Get crime records within a time range.
        
        Args:
            start: Start datetime (inclusive)
            end: End datetime (inclusive)
            
        Returns:
            List of CrimeRecord objects within the time range
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, original_lat, original_lon, offset_lat, offset_lon,
                       crime_type, timestamp, severity
                FROM crime_records
                WHERE timestamp >= ? AND timestamp <= ?
                ORDER BY timestamp DESC
            ''', (start.isoformat(), end.isoformat()))
            
            return [self._row_to_record(row) for row in cursor.fetchall()]
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Get aggregated statistics about crime records.
        
        Returns:
            Dictionary containing:
            - total: Total record count
            - date_range: {min_date, max_date}
            - type_distribution: {crime_type: count}
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Get total count
            cursor.execute('SELECT COUNT(*) as total FROM crime_records')
            total = cursor.fetchone()['total']
            
            # Get date range
            cursor.execute('''
                SELECT MIN(timestamp) as min_date, MAX(timestamp) as max_date
                FROM crime_records
            ''')
            date_row = cursor.fetchone()
            
            # Get type distribution
            cursor.execute('''
                SELECT crime_type, COUNT(*) as count
                FROM crime_records
                GROUP BY crime_type
                ORDER BY count DESC
            ''')
            type_distribution = {
                row['crime_type']: row['count'] 
                for row in cursor.fetchall()
            }
            
            return {
                'total': total,
                'date_range': {
                    'min_date': date_row['min_date'],
                    'max_date': date_row['max_date']
                } if date_row['min_date'] else None,
                'type_distribution': type_distribution
            }
    
    def delete_all(self) -> int:
        """
        Delete all crime records from the database.
        
        Returns:
            Number of records deleted
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Get count before deletion
            cursor.execute('SELECT COUNT(*) as count FROM crime_records')
            count = cursor.fetchone()['count']
            
            # Delete all records
            cursor.execute('DELETE FROM crime_records')
            conn.commit()
            
            return count
    
    def delete_by_type(self, crime_type: str) -> int:
        """
        Delete crime records by type.
        
        Args:
            crime_type: Type of crime to delete
            
        Returns:
            Number of records deleted
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Get count before deletion
            cursor.execute(
                'SELECT COUNT(*) as count FROM crime_records WHERE crime_type = ?',
                (crime_type,)
            )
            count = cursor.fetchone()['count']
            
            # Delete matching records
            cursor.execute(
                'DELETE FROM crime_records WHERE crime_type = ?',
                (crime_type,)
            )
            conn.commit()
            
            return count
    
    def get_total_count(self) -> int:
        """Get total number of crime records."""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('SELECT COUNT(*) as count FROM crime_records')
            return cursor.fetchone()['count']
    
    def _row_to_record(self, row: sqlite3.Row) -> CrimeRecord:
        """
        Convert a database row to a CrimeRecord object.
        
        Args:
            row: SQLite Row object
            
        Returns:
            CrimeRecord instance
        """
        timestamp = row['timestamp']
        if isinstance(timestamp, str):
            timestamp = datetime.fromisoformat(timestamp)
        
        return CrimeRecord(
            id=row['id'],
            original_lat=row['original_lat'],
            original_lon=row['original_lon'],
            offset_lat=row['offset_lat'],
            offset_lon=row['offset_lon'],
            crime_type=row['crime_type'],
            timestamp=timestamp,
            severity=row['severity']
        )
