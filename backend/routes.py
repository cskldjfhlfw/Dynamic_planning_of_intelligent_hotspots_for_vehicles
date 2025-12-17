"""
REST API Routes Module
Defines all API endpoints for the crime data simulation system.
"""

from datetime import datetime
from flask import Blueprint, request, jsonify, current_app

from models import BoundingBox
from repository import CrimeRepository
from generator import CrimeDataGenerator
from clustering import ClusteringService
from optimizer import RouteOptimizer


# Create Blueprint for API routes
api_bp = Blueprint('api', __name__)


# ========== Helper Functions ==========

def get_repository() -> CrimeRepository:
    """Get repository instance using app config."""
    db_path = current_app.config.get('DATABASE_PATH', 'crime_data.db')
    return CrimeRepository(db_path)


def parse_datetime(dt_string: str) -> datetime:
    """Parse datetime string in ISO format."""
    return datetime.fromisoformat(dt_string.replace('Z', '+00:00'))


# ========== Crime Data API ==========

@api_bp.route('/crime/generate', methods=['POST'])
def generate_crime_data():
    """
    Generate simulated crime data.
    
    Request Body:
        count: Number of records to generate
        bounds: {min_lat, max_lat, min_lon, max_lon}
        time_range: {start, end} - ISO format datetime strings
        max_offset: Maximum offset in meters (optional, default 100)
        seed: Random seed for reproducibility (optional)
    
    Response:
        success: Boolean
        count: Number of records generated
        message: Status message
    """
    try:
        data = request.get_json()
        
        # Validate required fields
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        count = data.get('count')
        if not count or count <= 0:
            return jsonify({'error': 'Count must be a positive integer'}), 400
        
        bounds_data = data.get('bounds')
        if not bounds_data:
            return jsonify({'error': 'Bounds are required'}), 400
        
        # Validate bounds
        try:
            bounds = BoundingBox(
                min_lat=bounds_data['min_lat'],
                max_lat=bounds_data['max_lat'],
                min_lon=bounds_data['min_lon'],
                max_lon=bounds_data['max_lon']
            )
            if bounds.min_lat >= bounds.max_lat or bounds.min_lon >= bounds.max_lon:
                return jsonify({
                    'error': 'Invalid bounding box: min values must be less than max values'
                }), 400
        except KeyError as e:
            return jsonify({'error': f'Missing bounds field: {e}'}), 400
        
        # Parse time range
        time_range = data.get('time_range', {})
        try:
            time_start = parse_datetime(time_range.get('start', '2024-01-01T00:00:00'))
            time_end = parse_datetime(time_range.get('end', datetime.now().isoformat()))
            if time_start >= time_end:
                return jsonify({
                    'error': 'Invalid time range: start must be before end'
                }), 400
        except (ValueError, TypeError) as e:
            return jsonify({'error': f'Invalid time format: {e}'}), 400
        
        max_offset = data.get('max_offset', 100.0)
        seed = data.get('seed')
        
        # Generate records
        generator = CrimeDataGenerator(seed=seed)
        records = generator.generate_records(
            count=count,
            bounds=bounds,
            time_start=time_start,
            time_end=time_end,
            max_offset_meters=max_offset
        )
        
        # Store in database
        repo = get_repository()
        inserted = repo.insert_records(records)
        
        return jsonify({
            'success': True,
            'count': inserted,
            'message': f'Successfully generated {inserted} crime records'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@api_bp.route('/crime/records', methods=['GET'])
def get_crime_records():
    """
    Get crime records with optional filtering.
    
    Query Parameters:
        page: Page number (default 1)
        page_size: Records per page (default 100)
        type: Filter by crime type
        min_lat, max_lat, min_lon, max_lon: Geographic bounds filter
        start_time, end_time: Time range filter (ISO format)
    
    Response:
        records: List of crime records
        total: Total count
        page: Current page
        page_size: Records per page
    """
    try:
        repo = get_repository()
        
        page = request.args.get('page', 1, type=int)
        page_size = request.args.get('page_size', 100, type=int)
        crime_type = request.args.get('type')
        
        # Check for geographic bounds filter
        min_lat = request.args.get('min_lat', type=float)
        max_lat = request.args.get('max_lat', type=float)
        min_lon = request.args.get('min_lon', type=float)
        max_lon = request.args.get('max_lon', type=float)
        
        # Check for time range filter
        start_time = request.args.get('start_time')
        end_time = request.args.get('end_time')
        
        # Apply filters
        if crime_type:
            # Validate crime type
            valid_types = CrimeDataGenerator.get_valid_crime_types()
            if crime_type not in valid_types:
                return jsonify({
                    'error': f'Unknown crime type: {crime_type}',
                    'valid_types': valid_types
                }), 400
            records = repo.get_by_type(crime_type)
        elif all(v is not None for v in [min_lat, max_lat, min_lon, max_lon]):
            bounds = BoundingBox(min_lat, max_lat, min_lon, max_lon)
            records = repo.get_by_bounds(bounds)
        elif start_time and end_time:
            try:
                start = parse_datetime(start_time)
                end = parse_datetime(end_time)
                records = repo.get_by_time_range(start, end)
            except ValueError as e:
                return jsonify({'error': f'Invalid time format: {e}'}), 400
        else:
            records = repo.get_all(page=page, page_size=page_size)
        
        total = repo.get_total_count()
        
        return jsonify({
            'records': [r.to_dict() for r in records],
            'total': total,
            'page': page,
            'page_size': page_size
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@api_bp.route('/crime/statistics', methods=['GET'])
def get_crime_statistics():
    """
    Get aggregated crime statistics.
    
    Response:
        total: Total record count
        date_range: {min_date, max_date}
        type_distribution: {crime_type: count}
    """
    try:
        repo = get_repository()
        stats = repo.get_statistics()
        return jsonify(stats)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@api_bp.route('/crime/records', methods=['DELETE'])
def delete_crime_records():
    """
    Delete crime records.
    
    Query Parameters:
        type: Delete only records of this type (optional)
              If not provided, deletes all records.
    
    Response:
        deleted_count: Number of records deleted
    """
    try:
        repo = get_repository()
        crime_type = request.args.get('type')
        
        if crime_type:
            # Validate crime type
            valid_types = CrimeDataGenerator.get_valid_crime_types()
            if crime_type not in valid_types:
                return jsonify({
                    'error': f'Unknown crime type: {crime_type}',
                    'valid_types': valid_types
                }), 400
            deleted = repo.delete_by_type(crime_type)
        else:
            deleted = repo.delete_all()
        
        return jsonify({'deleted_count': deleted})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ========== Hotspot Analysis API ==========

# Store latest hotspot analysis results
_hotspot_cache = {
    'hotspots': [],
    'analyzed_at': None
}





@api_bp.route('/hotspots/analyze', methods=['POST'])
def analyze_hotspots():
    """
    Perform hotspot clustering analysis.
    
    Request Body:
        eps: DBSCAN epsilon parameter (optional, default 0.01)
        min_samples: Minimum samples per cluster (optional, default 5)
    
    Response:
        hotspots: List of cluster results
        count: Number of hotspots found
    """
    try:
        data = request.get_json() or {}
        
        eps = data.get('eps', 0.01)
        min_samples = data.get('min_samples', 5)
        
        # Get all crime records
        repo = get_repository()
        records = repo.get_all(page=1, page_size=10000)  # Get all records
        
        if not records:
            return jsonify({
                'hotspots': [],
                'count': 0,
                'message': 'No crime records available for analysis'
            })
        
        # Perform clustering
        service = ClusteringService(eps=eps, min_samples=min_samples)
        hotspots = service.analyze_hotspots(records)
        
        # Cache results
        _hotspot_cache['hotspots'] = hotspots
        _hotspot_cache['analyzed_at'] = datetime.now().isoformat()
        
        return jsonify({
            'hotspots': [h.to_dict() for h in hotspots],
            'count': len(hotspots)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@api_bp.route('/hotspots', methods=['GET'])
def get_hotspots():
    """
    Get cached hotspot analysis results.
    
    Response:
        hotspots: List of cluster results
        count: Number of hotspots
        analyzed_at: When analysis was performed
    """
    return jsonify({
        'hotspots': [h.to_dict() for h in _hotspot_cache['hotspots']],
        'count': len(_hotspot_cache['hotspots']),
        'analyzed_at': _hotspot_cache['analyzed_at']
    })


# ========== Route Optimization API ==========

# Store latest route optimization results
_route_cache = {
    'routes': [],
    'generated_at': None
}


def reset_all_caches():
    """Reset all module-level caches. Used for testing."""
    global _hotspot_cache, _route_cache
    _hotspot_cache['hotspots'] = []
    _hotspot_cache['analyzed_at'] = None
    _route_cache['routes'] = []
    _route_cache['generated_at'] = None


@api_bp.route('/routes/optimize', methods=['POST'])
def optimize_routes():
    """
    Optimize patrol routes based on hotspots.
    
    Request Body:
        num_vehicles: Number of patrol vehicles (default 3)
        depot_lat: Depot latitude (default: center of hotspots)
        depot_lon: Depot longitude (default: center of hotspots)
        algorithm: 'vrp' | 'rl' (default 'vrp')
    
    Response:
        routes: List of optimized patrol routes
        algorithm: Algorithm used
        generated_at: Timestamp
    """
    try:
        data = request.get_json() or {}
        
        num_vehicles = data.get('num_vehicles', 3)
        algorithm = data.get('algorithm', 'vrp')
        
        # Check if hotspots are available
        if not _hotspot_cache['hotspots']:
            return jsonify({
                'error': 'No hotspot data available. Please run hotspot analysis first.',
                'routes': []
            }), 400
        
        hotspots = _hotspot_cache['hotspots']
        
        # Calculate default depot as center of hotspots
        if hotspots:
            default_lat = sum(h.center_lat for h in hotspots) / len(hotspots)
            default_lon = sum(h.center_lon for h in hotspots) / len(hotspots)
        else:
            default_lat, default_lon = 39.5, 116.7  # Default to Langfang area
        
        depot_lat = data.get('depot_lat', default_lat)
        depot_lon = data.get('depot_lon', default_lon)
        depot = (depot_lat, depot_lon)
        
        # Create optimizer and generate routes
        # Note: RL optimization is planned for future implementation
        # Currently only VRP is supported
        if algorithm == 'rl':
            # RL not yet implemented, fall back to VRP with a warning
            algorithm = 'vrp'
        
        optimizer = RouteOptimizer(num_vehicles=num_vehicles)
        routes = optimizer.optimize_routes_vrp(hotspots, depot)
        
        # Cache results
        _route_cache['routes'] = routes
        _route_cache['generated_at'] = datetime.now().isoformat()
        
        return jsonify({
            'routes': [r.to_dict() for r in routes],
            'algorithm': algorithm,
            'num_vehicles': num_vehicles,
            'depot': {'lat': depot_lat, 'lon': depot_lon},
            'generated_at': _route_cache['generated_at']
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@api_bp.route('/routes', methods=['GET'])
def get_routes():
    """
    Get cached route optimization results.
    
    Response:
        routes: List of patrol routes
        generated_at: When routes were generated
    """
    return jsonify({
        'routes': [r.to_dict() if hasattr(r, 'to_dict') else r for r in _route_cache['routes']],
        'generated_at': _route_cache['generated_at']
    })


# ========== Road-Snapped Route Optimization API ==========

# Store snapped routes and simulation state
_snapped_route_cache = {
    'routes': [],
    'snapped_routes': [],
    'generated_at': None
}

_simulation_state = {
    'simulator': None,
    'status': 'stopped'
}


@api_bp.route('/routes/optimize-snapped', methods=['POST'])
def optimize_routes_snapped():
    """
    Optimize patrol routes with road network snapping.
    
    Request Body:
        num_vehicles: Number of patrol vehicles (default 3)
        depot_lat: Depot latitude
        depot_lon: Depot longitude
        algorithm: 'vrp' | 'rl' (default 'vrp')
        max_snap_distance: Maximum snapping distance in meters (default 500)
    
    Response:
        routes: List of optimized patrol routes
        snapped_routes: List of road-snapped route details
        algorithm: Algorithm used
        generated_at: Timestamp
    """
    try:
        from optimizer import RoadSnappedRouteOptimizer
        from road_snapper import RoadSnapper
        from road_network import RoadNetworkPreprocessor
        from osm_parser import get_road_network
        
        data = request.get_json() or {}
        
        num_vehicles = data.get('num_vehicles', 3)
        algorithm = data.get('algorithm', 'vrp')
        max_snap_distance = data.get('max_snap_distance', 500.0)
        
        # Check if hotspots are available
        if not _hotspot_cache['hotspots']:
            return jsonify({
                'error': 'No hotspot data available. Please run hotspot analysis first.',
                'routes': []
            }), 400
        
        hotspots = _hotspot_cache['hotspots']
        
        # Calculate default depot
        if hotspots:
            default_lat = sum(h.center_lat for h in hotspots) / len(hotspots)
            default_lon = sum(h.center_lon for h in hotspots) / len(hotspots)
        else:
            default_lat, default_lon = 39.5, 116.7
        
        depot_lat = data.get('depot_lat', default_lat)
        depot_lon = data.get('depot_lon', default_lon)
        depot = (depot_lat, depot_lon)
        
        # Try to load real OSM road network
        road_network = get_road_network()
        
        if road_network is None:
            # Fallback to demo network if OSM not available
            road_network = RoadNetworkPreprocessor()
            _build_demo_road_network(road_network, hotspots, depot)
            network_source = 'demo'
        else:
            # Preprocess the real road network
            stats = road_network.preprocess(min_priority=0)
            network_source = 'osm'
        
        # Create road snapper
        snapper = RoadSnapper(road_network)
        snapper.DEFAULT_MAX_DISTANCE = max_snap_distance
        
        # Create optimizer with road snapping
        optimizer = RoadSnappedRouteOptimizer(num_vehicles=num_vehicles)
        optimizer.set_road_snapper(snapper)
        
        # Optimize routes (RL not yet implemented, always use VRP)
        # Note: RL optimization is planned for future implementation
        if algorithm == 'rl':
            algorithm = 'vrp'  # Fall back to VRP
        
        routes, snapped_routes = optimizer.optimize_routes_with_snapping(
            hotspots, depot
        )
        
        # Cache results
        _snapped_route_cache['routes'] = routes
        _snapped_route_cache['snapped_routes'] = snapped_routes
        _snapped_route_cache['generated_at'] = datetime.now().isoformat()
        
        return jsonify({
            'routes': [r.to_dict() for r in routes],
            'snapped_routes': [sr.to_dict() for sr in snapped_routes],
            'algorithm': algorithm,
            'num_vehicles': num_vehicles,
            'depot': {'lat': depot_lat, 'lon': depot_lon},
            'network_source': network_source,
            'network_nodes': road_network.graph.number_of_nodes(),
            'network_edges': road_network.graph.number_of_edges(),
            'generated_at': _snapped_route_cache['generated_at']
        })
        
    except Exception as e:
        import traceback
        return jsonify({'error': str(e), 'traceback': traceback.format_exc()}), 500


def _build_demo_road_network(network, hotspots, depot):
    """Build a demo road network connecting hotspots (fallback when OSM not available)."""
    # Create edges connecting depot to all hotspots and between nearby hotspots
    all_points = [depot] + [(h.center_lat, h.center_lon) for h in hotspots]
    
    edges = []
    for i, p1 in enumerate(all_points):
        for j, p2 in enumerate(all_points):
            if i < j:
                # Add edge between points
                edges.append((p1, p2, 'primary'))
                
                # Add intermediate points for more realistic paths
                mid_lat = (p1[0] + p2[0]) / 2
                mid_lon = (p1[1] + p2[1]) / 2
                edges.append((p1, (mid_lat, mid_lon), 'secondary'))
                edges.append(((mid_lat, mid_lon), p2, 'secondary'))
    
    network.build_from_coordinates(edges)


# ========== Vehicle Simulation API ==========

@api_bp.route('/simulation/start', methods=['POST'])
def start_simulation():
    """
    Start vehicle simulation.
    
    Request Body:
        speed_kmh: Simulation speed in km/h (default 40)
        loop: Whether to loop routes (default true)
    
    Response:
        status: Simulation status
        message: Status message
    """
    try:
        from vehicle_simulator import VehicleSimulator, SimulationConfig
        from broadcast_service import broadcast_service
        
        data = request.get_json() or {}
        speed_kmh = data.get('speed_kmh', 40.0)
        loop = data.get('loop', True)
        
        # Check if snapped routes are available
        if not _snapped_route_cache['snapped_routes']:
            return jsonify({
                'error': 'No snapped routes available. Please run route optimization first.',
                'status': 'error'
            }), 400
        
        # Create or get simulator
        if _simulation_state['simulator'] is None:
            config = SimulationConfig(
                speed_kmh=speed_kmh,
                loop_route=loop,
                update_interval=1.0
            )
            _simulation_state['simulator'] = VehicleSimulator(config)
        
        simulator = _simulation_state['simulator']
        
        # Set routes
        simulator.set_routes(_snapped_route_cache['snapped_routes'])
        
        # Set broadcast callback
        def on_update(states):
            broadcast_service.broadcast_vehicle_update(states)
        
        simulator.set_update_callback(on_update)
        
        # Start simulation
        simulator.start(speed_kmh)
        _simulation_state['status'] = 'running'
        
        # Broadcast status
        broadcast_service.broadcast_simulation_status('started', {
            'speed_kmh': speed_kmh,
            'vehicle_count': len(_snapped_route_cache['snapped_routes'])
        })
        
        return jsonify({
            'status': 'running',
            'message': 'Simulation started',
            'speed_kmh': speed_kmh,
            'vehicle_count': len(_snapped_route_cache['snapped_routes'])
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'status': 'error'}), 500


@api_bp.route('/simulation/stop', methods=['POST'])
def stop_simulation():
    """
    Stop vehicle simulation.
    
    Response:
        status: Simulation status
        message: Status message
    """
    try:
        from broadcast_service import broadcast_service
        
        if _simulation_state['simulator']:
            _simulation_state['simulator'].stop()
        
        _simulation_state['status'] = 'stopped'
        
        # Broadcast status
        broadcast_service.broadcast_simulation_status('stopped')
        
        return jsonify({
            'status': 'stopped',
            'message': 'Simulation stopped'
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'status': 'error'}), 500


@api_bp.route('/simulation/status', methods=['GET'])
def get_simulation_status():
    """
    Get current simulation status.
    
    Response:
        status: Current status (running/stopped/paused)
        vehicle_count: Number of vehicles
    """
    vehicle_count = 0
    if _simulation_state['simulator']:
        vehicle_count = len(_simulation_state['simulator'].get_vehicle_states())
    
    return jsonify({
        'status': _simulation_state['status'],
        'vehicle_count': vehicle_count
    })


# ========== Vehicle Status API ==========

@api_bp.route('/vehicles', methods=['GET'])
def get_all_vehicles():
    """
    Get all vehicle states.
    
    Response:
        vehicles: List of vehicle states
        count: Number of vehicles
    """
    vehicles = []
    if _simulation_state['simulator']:
        states = _simulation_state['simulator'].get_vehicle_states()
        vehicles = [s.to_dict() for s in states]
    
    return jsonify({
        'vehicles': vehicles,
        'count': len(vehicles)
    })


@api_bp.route('/vehicles/<int:vehicle_id>', methods=['GET'])
def get_vehicle(vehicle_id):
    """
    Get specific vehicle state.
    
    Response:
        vehicle: Vehicle state or null
    """
    vehicle = None
    if _simulation_state['simulator']:
        state = _simulation_state['simulator'].get_vehicle_state(vehicle_id)
        if state:
            vehicle = state.to_dict()
    
    if vehicle is None:
        return jsonify({'error': f'Vehicle {vehicle_id} not found'}), 404
    
    return jsonify({'vehicle': vehicle})


@api_bp.route('/vehicles/position', methods=['POST'])
def update_vehicle_position():
    """
    Update vehicle position from real data source.
    
    Request Body:
        vehicle_id: Vehicle identifier
        latitude: Current latitude
        longitude: Current longitude
        heading: Current heading (optional)
        speed: Current speed in km/h (optional)
    
    Response:
        vehicle: Updated vehicle state
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'Request body required'}), 400
        
        vehicle_id = data.get('vehicle_id')
        latitude = data.get('latitude')
        longitude = data.get('longitude')
        
        if vehicle_id is None or latitude is None or longitude is None:
            return jsonify({'error': 'vehicle_id, latitude, and longitude are required'}), 400
        
        # Create simulator if not exists
        if _simulation_state['simulator'] is None:
            from vehicle_simulator import VehicleSimulator
            _simulation_state['simulator'] = VehicleSimulator()
        
        # Update position
        state = _simulation_state['simulator'].update_real_vehicle_position(
            vehicle_id=vehicle_id,
            latitude=latitude,
            longitude=longitude,
            heading=data.get('heading'),
            speed=data.get('speed')
        )
        
        # Broadcast update
        from broadcast_service import broadcast_service
        if state:
            broadcast_service.broadcast_vehicle_update([state])
        
        return jsonify({
            'vehicle': state.to_dict() if state else None
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ========== Health Check ==========

@api_bp.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint."""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'simulation_status': _simulation_state['status']
    })


# ========== Root Info ==========

@api_bp.route('/', methods=['GET'])
def api_info():
    """API information endpoint."""
    return jsonify({
        'name': 'Crime Data Simulation API',
        'version': '2.0.0',
        'endpoints': {
            'crime': {
                'generate': 'POST /api/crime/generate',
                'records': 'GET /api/crime/records',
                'statistics': 'GET /api/crime/statistics',
                'delete': 'DELETE /api/crime/records'
            },
            'hotspots': {
                'analyze': 'POST /api/hotspots/analyze',
                'list': 'GET /api/hotspots'
            },
            'routes': {
                'optimize': 'POST /api/routes/optimize',
                'optimize_snapped': 'POST /api/routes/optimize-snapped',
                'list': 'GET /api/routes'
            },
            'simulation': {
                'start': 'POST /api/simulation/start',
                'stop': 'POST /api/simulation/stop',
                'status': 'GET /api/simulation/status'
            },
            'vehicles': {
                'list': 'GET /api/vehicles',
                'get': 'GET /api/vehicles/<id>',
                'update_position': 'POST /api/vehicles/position'
            },
            'health': 'GET /api/health'
        }
    })
