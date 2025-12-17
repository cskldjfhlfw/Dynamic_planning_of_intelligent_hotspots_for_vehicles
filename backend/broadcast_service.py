"""
Broadcast Service Module
Manages WebSocket connections and broadcasts vehicle state updates.

This module provides:
1. WebSocket client management
2. Vehicle state broadcasting
3. Simulation status broadcasting
"""

import json
import logging
from typing import Dict, List, Optional, Set, Any
from dataclasses import dataclass
from enum import Enum

from models import VehicleState

logger = logging.getLogger(__name__)


class MessageType(Enum):
    """WebSocket message types."""
    VEHICLE_UPDATE = "vehicle_update"
    SIMULATION_STATUS = "simulation_status"
    ERROR = "error"
    CONNECTED = "connected"


@dataclass
class BroadcastMessage:
    """A message to be broadcast to clients."""
    type: str
    data: Any
    
    def to_json(self) -> str:
        return json.dumps({
            'type': self.type,
            'data': self.data
        })


class BroadcastService:
    """
    Service for managing WebSocket connections and broadcasting updates.
    
    This class is designed to work with Flask-SocketIO but can be adapted
    for other WebSocket implementations.
    """
    
    def __init__(self):
        """Initialize broadcast service."""
        self._socketio = None
        self._connected_clients: Set[str] = set()
        self._room = 'vehicle_updates'
    
    def init_socketio(self, socketio) -> None:
        """
        Initialize with Flask-SocketIO instance.
        
        Args:
            socketio: Flask-SocketIO instance
        """
        self._socketio = socketio
        self._register_handlers()
    
    def _register_handlers(self) -> None:
        """Register WebSocket event handlers."""
        if not self._socketio:
            return
        
        @self._socketio.on('connect')
        def handle_connect():
            from flask import request
            client_id = request.sid
            self._connected_clients.add(client_id)
            self._socketio.emit('connected', {
                'client_id': client_id,
                'message': 'Connected to vehicle update service'
            }, room=client_id)
            logger.info(f"Client connected: {client_id}")
        
        @self._socketio.on('disconnect')
        def handle_disconnect():
            from flask import request
            client_id = request.sid
            self._connected_clients.discard(client_id)
            logger.info(f"Client disconnected: {client_id}")
        
        @self._socketio.on('subscribe_vehicles')
        def handle_subscribe():
            from flask import request
            client_id = request.sid
            self._socketio.server.enter_room(client_id, self._room)
            logger.info(f"Client {client_id} subscribed to vehicle updates")
        
        @self._socketio.on('unsubscribe_vehicles')
        def handle_unsubscribe():
            from flask import request
            client_id = request.sid
            self._socketio.server.leave_room(client_id, self._room)
            logger.info(f"Client {client_id} unsubscribed from vehicle updates")
    
    def broadcast_vehicle_update(self, states: List[VehicleState]) -> None:
        """
        Broadcast vehicle state updates to all subscribed clients.
        
        Args:
            states: List of vehicle states to broadcast
        """
        if not self._socketio:
            return
        
        data = {
            'vehicles': [state.to_dict() for state in states],
            'count': len(states)
        }
        
        self._socketio.emit(
            MessageType.VEHICLE_UPDATE.value,
            data,
            room=self._room
        )
    
    def broadcast_simulation_status(self, status: str, details: Optional[Dict] = None) -> None:
        """
        Broadcast simulation status change to all clients.
        
        Args:
            status: Simulation status (started/stopped/paused)
            details: Optional additional details
        """
        if not self._socketio:
            return
        
        data = {
            'status': status,
            'details': details or {}
        }
        
        self._socketio.emit(
            MessageType.SIMULATION_STATUS.value,
            data,
            room=self._room
        )
    
    def broadcast_error(self, error_message: str, error_code: Optional[str] = None) -> None:
        """
        Broadcast error message to all clients.
        
        Args:
            error_message: Error description
            error_code: Optional error code
        """
        if not self._socketio:
            return
        
        data = {
            'message': error_message,
            'code': error_code
        }
        
        self._socketio.emit(
            MessageType.ERROR.value,
            data,
            room=self._room
        )
    
    def get_connected_count(self) -> int:
        """Get number of connected clients."""
        return len(self._connected_clients)
    
    def is_initialized(self) -> bool:
        """Check if SocketIO is initialized."""
        return self._socketio is not None


# Global broadcast service instance
broadcast_service = BroadcastService()
