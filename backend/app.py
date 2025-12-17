"""
Flask Application Entry Point
Crime Data Simulation System - Backend Service

Features:
- Crime data generation and management
- Hotspot clustering analysis
- Route optimization with road snapping
- Real-time vehicle simulation via WebSocket
"""

from flask import Flask
from flask_cors import CORS

# Try to import SocketIO, fall back gracefully if not available
try:
    from flask_socketio import SocketIO
    HAS_SOCKETIO = True
except ImportError:
    HAS_SOCKETIO = False
    SocketIO = None

# Global SocketIO instance
socketio = None


def create_app(db_path: str = "crime_data.db") -> Flask:
    """
    Create and configure the Flask application.
    
    Args:
        db_path: Path to the SQLite database file
        
    Returns:
        Configured Flask application instance
    """
    global socketio
    
    app = Flask(__name__)
    
    # Configure CORS to allow frontend requests
    CORS(app, resources={
        r"/api/*": {
            "origins": ["http://localhost:*", "http://127.0.0.1:*", "file://*", "*"],
            "methods": ["GET", "POST", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type"]
        }
    })
    
    # Store database path in app config
    app.config['DATABASE_PATH'] = db_path
    app.config['SECRET_KEY'] = 'patrol-simulation-secret-key'
    
    # Initialize SocketIO if available
    if HAS_SOCKETIO:
        socketio = SocketIO(
            app,
            cors_allowed_origins="*",
            async_mode='eventlet' if _has_eventlet() else 'threading'
        )
        
        # Initialize broadcast service with SocketIO
        from broadcast_service import broadcast_service
        broadcast_service.init_socketio(socketio)
    
    # Register blueprints (routes)
    from routes import api_bp
    app.register_blueprint(api_bp, url_prefix='/api')
    
    # Initialize database
    from repository import CrimeRepository
    repo = CrimeRepository(db_path)
    repo.init_db()
    
    return app


def _has_eventlet() -> bool:
    """Check if eventlet is available."""
    try:
        import eventlet
        return True
    except ImportError:
        return False


# Create default application instance
app = create_app()


@app.route('/')
def index():
    """Root endpoint - API info."""
    return {
        'message': 'Crime Data Simulation Backend Service',
        'api_base': '/api',
        'websocket': HAS_SOCKETIO,
        'features': [
            'Crime data generation',
            'Hotspot clustering',
            'Route optimization with road snapping',
            'Real-time vehicle simulation'
        ]
    }


if __name__ == '__main__':
    if HAS_SOCKETIO and socketio:
        # Run with SocketIO support
        socketio.run(app, host='0.0.0.0', port=5000, debug=True)
    else:
        # Run without WebSocket support
        app.run(host='0.0.0.0', port=5000, debug=True)
