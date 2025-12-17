/**
 * Vehicle Simulation Module
 * Handles WebSocket connection and vehicle rendering for patrol simulation.
 */

class VehicleSimulationManager {
    constructor(options = {}) {
        this.apiBase = options.apiBase || 'http://localhost:5000/api';
        this.wsUrl = options.wsUrl || 'ws://localhost:5000';
        this.socket = null;
        this.vehicles = new Map(); // vehicle_id -> vehicle state
        this.vehicleMarkers = new Map(); // vehicle_id -> Leaflet marker
        this.vehicleAnimations = new Map(); // vehicle_id -> animation state for smooth movement
        this.map = null;
        this.isConnected = false;
        this.simulationStatus = 'stopped';
        this.onStatusChange = options.onStatusChange || (() => {});
        this.onVehicleUpdate = options.onVehicleUpdate || (() => {});
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 2000;
        
        // 3D mode support
        this.is3DMode = false;
        this.threeJSRenderer = null;
        
        // 平滑移动参数
        this.animationDuration = 800; // 动画持续时间（毫秒）
        this._animationFrame = null;
    }
    
    /**
     * Set render mode (2D or 3D)
     * @param {boolean} is3D - Whether to use 3D mode
     * @param {object} renderer - ThreeJS3DRenderer instance (for 3D mode)
     */
    setRenderMode(is3D, renderer) {
        this.is3DMode = is3D;
        this.threeJSRenderer = renderer;
        
        if (is3D) {
            // Clear 2D markers when switching to 3D
            this.clearVehicles();
            // Create 3D entities for existing vehicles
            this.vehicles.forEach(vehicle => {
                this._update3DVehicle(vehicle);
            });
        } else {
            // Clear 3D vehicles when switching to 2D
            if (this.threeJSRenderer && this.threeJSRenderer.clearVehicles) {
                this.threeJSRenderer.clearVehicles();
            }
            // Recreate 2D markers for existing vehicles
            this.vehicles.forEach(vehicle => {
                this._updateVehicleMarker(vehicle);
            });
        }
    }

    /**
     * Initialize with Leaflet map instance
     */
    init(map) {
        this.map = map;
        this._initWebSocket();
    }

    /**
     * Initialize WebSocket connection
     */
    _initWebSocket() {
        // Check if Socket.IO is available
        if (typeof io === 'undefined') {
            console.warn('Socket.IO not loaded, using polling fallback');
            this._startPolling();
            return;
        }

        try {
            // 设置连接超时，如果3秒内无法连接则使用轮询
            const connectionTimeout = setTimeout(() => {
                if (!this.isConnected && !this._pollingInterval) {
                    console.warn('WebSocket connection timeout, using polling fallback');
                    this._startPolling();
                }
            }, 3000);
            
            this.socket = io(this.wsUrl, {
                transports: ['websocket', 'polling'],
                reconnection: true,
                reconnectionAttempts: this.maxReconnectAttempts,
                reconnectionDelay: this.reconnectDelay,
                timeout: 5000
            });

            this.socket.on('connect', () => {
                console.log('WebSocket connected');
                clearTimeout(connectionTimeout);
                this.isConnected = true;
                this.reconnectAttempts = 0;
                this.socket.emit('subscribe_vehicles');
                this.onStatusChange({ connected: true });
                // 停止轮询（如果正在运行）
                if (this._pollingInterval) {
                    clearInterval(this._pollingInterval);
                    this._pollingInterval = null;
                    console.log('Polling stopped, using WebSocket');
                }
            });

            this.socket.on('disconnect', () => {
                console.log('WebSocket disconnected');
                this.isConnected = false;
                this.onStatusChange({ connected: false });
                // 断开后启动轮询
                if (!this._pollingInterval) {
                    this._startPolling();
                }
            });

            this.socket.on('connect_error', (error) => {
                console.warn('WebSocket connection error, using polling fallback:', error.message);
                clearTimeout(connectionTimeout);
                if (!this._pollingInterval) {
                    this._startPolling();
                }
            });

            this.socket.on('vehicle_update', (data) => {
                this._handleVehicleUpdate(data);
            });

            this.socket.on('simulation_status', (data) => {
                this.simulationStatus = data.status;
                this.onStatusChange({ simulationStatus: data.status, details: data.details });
            });

            this.socket.on('error', (error) => {
                console.error('WebSocket error:', error);
            });

        } catch (error) {
            console.error('Failed to initialize WebSocket:', error);
            this._startPolling();
        }
    }

    /**
     * Fallback polling for environments without WebSocket
     */
    _startPolling() {
        if (this._pollingInterval) {
            console.log('Polling already running');
            return;
        }
        
        console.log('Starting polling fallback for vehicle updates');
        this.onStatusChange({ connected: true, pollingMode: true });
        
        // 立即执行一次轮询
        this._pollOnce();
        
        this._pollingInterval = setInterval(() => {
            this._pollOnce();
        }, 1000);
    }
    
    /**
     * Execute one polling cycle
     */
    async _pollOnce() {
        // 轮询车辆数据
        try {
            const response = await fetch(`${this.apiBase}/vehicles`);
            const data = await response.json();
            if (data.vehicles && data.vehicles.length > 0) {
                this._handleVehicleUpdate({ vehicles: data.vehicles });
            }
        } catch (error) {
            // 静默处理错误，避免控制台刷屏
        }
        
        // 同时轮询模拟状态
        try {
            const statusResponse = await fetch(`${this.apiBase}/simulation/status`);
            const statusData = await statusResponse.json();
            if (statusData.status && statusData.status !== this.simulationStatus) {
                this.simulationStatus = statusData.status;
                this.onStatusChange({ simulationStatus: statusData.status });
            }
        } catch (error) {
            // 静默处理错误
        }
    }

    /**
     * Handle vehicle update from server
     */
    _handleVehicleUpdate(data) {
        if (!data.vehicles) {
            console.warn('No vehicles in update data:', data);
            return;
        }

        console.log(`Received vehicle update: ${data.vehicles.length} vehicles, is3DMode: ${this.is3DMode}`);

        data.vehicles.forEach(vehicle => {
            this.vehicles.set(vehicle.vehicle_id, vehicle);
            
            if (this.is3DMode) {
                this._update3DVehicle(vehicle);
            } else {
                this._updateVehicleMarker(vehicle);
            }
        });

        this.onVehicleUpdate(Array.from(this.vehicles.values()));
    }
    
    /**
     * Update or create 3D vehicle entity
     */
    _update3DVehicle(vehicle) {
        // 尝试使用传入的renderer或全局ThreeJS3DRenderer
        const renderer = this.threeJSRenderer || (typeof ThreeJS3DRenderer !== 'undefined' ? ThreeJS3DRenderer : null);
        
        if (!renderer) {
            console.warn('ThreeJS renderer not available for 3D vehicle update');
            return;
        }
        
        console.log(`Updating 3D vehicle ${vehicle.vehicle_id} at [${vehicle.latitude}, ${vehicle.longitude}], status: ${vehicle.status}`);
        
        // Check if vehicle entity exists
        if (renderer.getVehicleEntity && renderer.getVehicleEntity(vehicle.vehicle_id)) {
            // Update existing vehicle
            if (renderer.updateVehicle) {
                renderer.updateVehicle(vehicle);
            }
        } else {
            // Create new vehicle
            console.log(`Creating new 3D vehicle entity for vehicle ${vehicle.vehicle_id}`);
            if (renderer.addVehicle) {
                renderer.addVehicle(vehicle);
            }
        }
    }

    /**
     * Update or create vehicle marker on map with smooth animation
     */
    _updateVehicleMarker(vehicle) {
        if (!this.map) {
            console.warn('Map not available for vehicle marker update');
            return;
        }

        const targetPosition = [vehicle.latitude, vehicle.longitude];
        
        let marker = this.vehicleMarkers.get(vehicle.vehicle_id);

        if (!marker) {
            // Create new marker
            console.log(`Creating new 2D marker for vehicle ${vehicle.vehicle_id}`);
            marker = this._createVehicleMarker(vehicle);
            this.vehicleMarkers.set(vehicle.vehicle_id, marker);
            marker.addTo(this.map);
            
            // 初始化动画状态
            this.vehicleAnimations.set(vehicle.vehicle_id, {
                currentLat: vehicle.latitude,
                currentLng: vehicle.longitude,
                targetLat: vehicle.latitude,
                targetLng: vehicle.longitude,
                currentHeading: vehicle.heading || 0,
                targetHeading: vehicle.heading || 0
            });
        } else {
            // 获取当前动画状态
            let animState = this.vehicleAnimations.get(vehicle.vehicle_id);
            if (!animState) {
                const currentPos = marker.getLatLng();
                animState = {
                    currentLat: currentPos.lat,
                    currentLng: currentPos.lng,
                    targetLat: vehicle.latitude,
                    targetLng: vehicle.longitude,
                    currentHeading: vehicle.heading || 0,
                    targetHeading: vehicle.heading || 0
                };
                this.vehicleAnimations.set(vehicle.vehicle_id, animState);
            }
            
            // 更新目标位置
            animState.targetLat = vehicle.latitude;
            animState.targetLng = vehicle.longitude;
            animState.targetHeading = vehicle.heading || animState.targetHeading;
            
            this._updateMarkerPopup(marker, vehicle);
            this._updateMarkerStyle(marker, vehicle);
        }
        
        // 启动平滑动画循环（如果尚未运行）
        this._startSmoothAnimation();
    }
    
    /**
     * 启动平滑动画循环
     */
    _startSmoothAnimation() {
        if (this._animationFrame) return; // 已经在运行
        
        const animate = () => {
            let hasActiveAnimations = false;
            
            this.vehicleAnimations.forEach((animState, vehicleId) => {
                const marker = this.vehicleMarkers.get(vehicleId);
                if (!marker) return;
                
                // 计算位置差异
                const latDiff = animState.targetLat - animState.currentLat;
                const lngDiff = animState.targetLng - animState.currentLng;
                
                // 如果差异很小，直接设置到目标位置
                const threshold = 0.000001;
                if (Math.abs(latDiff) < threshold && Math.abs(lngDiff) < threshold) {
                    animState.currentLat = animState.targetLat;
                    animState.currentLng = animState.targetLng;
                } else {
                    // 平滑插值（lerp factor）
                    const lerpFactor = 0.15;
                    animState.currentLat += latDiff * lerpFactor;
                    animState.currentLng += lngDiff * lerpFactor;
                    hasActiveAnimations = true;
                }
                
                // 更新标记位置
                marker.setLatLng([animState.currentLat, animState.currentLng]);
                
                // 平滑旋转
                if (typeof marker.setRotationAngle === 'function') {
                    let headingDiff = animState.targetHeading - animState.currentHeading;
                    // 处理角度环绕
                    while (headingDiff > 180) headingDiff -= 360;
                    while (headingDiff < -180) headingDiff += 360;
                    
                    if (Math.abs(headingDiff) > 0.5) {
                        animState.currentHeading += headingDiff * 0.12;
                        hasActiveAnimations = true;
                    } else {
                        animState.currentHeading = animState.targetHeading;
                    }
                    marker.setRotationAngle(animState.currentHeading);
                }
            });
            
            // 如果还有活动动画，继续循环
            if (hasActiveAnimations || this.simulationStatus === 'running') {
                this._animationFrame = requestAnimationFrame(animate);
            } else {
                this._animationFrame = null;
            }
        };
        
        this._animationFrame = requestAnimationFrame(animate);
    }

    /**
     * Create a new vehicle marker
     */
    _createVehicleMarker(vehicle) {
        const icon = this._createVehicleIcon(vehicle);
        const markerOptions = {
            icon: icon
        };
        
        // Add rotation if plugin is available
        if (typeof L.Marker.prototype.setRotationAngle === 'function') {
            markerOptions.rotationAngle = vehicle.heading;
            markerOptions.rotationOrigin = 'center center';
        }
        
        const marker = L.marker([vehicle.latitude, vehicle.longitude], markerOptions);
        marker.bindPopup(this._createPopupContent(vehicle));
        return marker;
    }

    /**
     * Create vehicle icon based on status - Simple tracking dot for 2D mode
     */
    _createVehicleIcon(vehicle) {
        const color = this._getStatusColor(vehicle.status);
        const size = 16;

        // Simple colored circle for 2D tracking
        const svgIcon = `
            <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
                <circle cx="${size/2}" cy="${size/2}" r="${size/2 - 1}" fill="${color}" stroke="white" stroke-width="2"/>
            </svg>
        `;

        return L.divIcon({
            html: svgIcon,
            className: 'vehicle-tracking-dot',
            iconSize: [size, size],
            iconAnchor: [size/2, size/2]
        });
    }

    /**
     * Get color based on vehicle status
     */
    _getStatusColor(status) {
        const colors = {
            'patrolling': '#4CAF50',  // Green
            'at_waypoint': '#2196F3', // Blue
            'idle': '#9E9E9E',        // Gray
            'completed': '#FF9800',   // Orange
            'deviation': '#F44336'    // Red
        };
        return colors[status] || colors['idle'];
    }

    /**
     * Create popup content for vehicle
     */
    _createPopupContent(vehicle) {
        return `
            <div class="vehicle-popup">
                <h4>巡逻车 #${vehicle.vehicle_id}</h4>
                <p><strong>状态:</strong> ${this._translateStatus(vehicle.status)}</p>
                <p><strong>速度:</strong> ${vehicle.speed.toFixed(1)} km/h</p>
                <p><strong>航向:</strong> ${vehicle.heading.toFixed(1)}°</p>
                <p><strong>进度:</strong> ${(vehicle.route_progress * 100).toFixed(1)}%</p>
                ${vehicle.is_deviation ? '<p class="deviation-warning">⚠️ 偏离路线</p>' : ''}
            </div>
        `;
    }

    /**
     * Translate status to Chinese
     */
    _translateStatus(status) {
        const translations = {
            'patrolling': '巡逻中',
            'at_waypoint': '到达路径点',
            'idle': '待命',
            'completed': '已完成'
        };
        return translations[status] || status;
    }

    /**
     * Update marker popup content
     */
    _updateMarkerPopup(marker, vehicle) {
        marker.setPopupContent(this._createPopupContent(vehicle));
    }

    /**
     * Update marker style based on status
     */
    _updateMarkerStyle(marker, vehicle) {
        const icon = this._createVehicleIcon(vehicle);
        marker.setIcon(icon);
    }

    /**
     * Start simulation
     */
    async startSimulation(options = {}) {
        try {
            console.log('Starting simulation with options:', options);
            const response = await fetch(`${this.apiBase}/simulation/start`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    speed_kmh: options.speed || 40,
                    loop: options.loop !== false
                })
            });

            const data = await response.json();
            console.log('Simulation start response:', data);
            
            if (response.ok) {
                this.simulationStatus = 'running';
                this.onStatusChange({ simulationStatus: 'running' });
                
                // 立即获取车辆数据，然后多次重试确保获取到
                await this._fetchVehiclesOnce();
                setTimeout(() => this._fetchVehiclesOnce(), 500);
                setTimeout(() => this._fetchVehiclesOnce(), 1500);
            } else {
                console.error('Simulation start failed:', data);
                throw new Error(data.error || 'Failed to start simulation');
            }
            return data;
        } catch (error) {
            console.error('Failed to start simulation:', error);
            throw error;
        }
    }
    
    /**
     * Fetch vehicles once (for immediate update after start)
     */
    async _fetchVehiclesOnce() {
        try {
            const response = await fetch(`${this.apiBase}/vehicles`);
            const data = await response.json();
            console.log('Fetched vehicles:', data);
            if (data.vehicles && data.vehicles.length > 0) {
                this._handleVehicleUpdate({ vehicles: data.vehicles });
            }
        } catch (error) {
            console.error('Failed to fetch vehicles:', error);
        }
    }

    /**
     * Stop simulation
     */
    async stopSimulation() {
        try {
            const response = await fetch(`${this.apiBase}/simulation/stop`, {
                method: 'POST'
            });

            const data = await response.json();
            if (response.ok) {
                this.simulationStatus = 'stopped';
                this.onStatusChange({ simulationStatus: 'stopped' });
            }
            return data;
        } catch (error) {
            console.error('Failed to stop simulation:', error);
            throw error;
        }
    }

    /**
     * Get simulation status
     */
    async getStatus() {
        try {
            const response = await fetch(`${this.apiBase}/simulation/status`);
            return await response.json();
        } catch (error) {
            console.error('Failed to get status:', error);
            throw error;
        }
    }

    /**
     * Optimize routes with road snapping
     */
    async optimizeRoutes(options = {}) {
        try {
            const response = await fetch(`${this.apiBase}/routes/optimize-snapped`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    num_vehicles: options.numVehicles || 3,
                    algorithm: options.algorithm || 'vrp',
                    depot_lat: options.depotLat,
                    depot_lon: options.depotLon
                })
            });

            return await response.json();
        } catch (error) {
            console.error('Failed to optimize routes:', error);
            throw error;
        }
    }

    /**
     * Clear all vehicle markers and state
     * @param {boolean} clearState - Whether to also clear vehicle state data (default: true)
     */
    clearVehicles(clearState = true) {
        // 停止动画循环
        if (this._animationFrame) {
            cancelAnimationFrame(this._animationFrame);
            this._animationFrame = null;
        }
        
        // Clear 2D markers
        this.vehicleMarkers.forEach(marker => {
            if (this.map) {
                this.map.removeLayer(marker);
            }
        });
        this.vehicleMarkers.clear();
        this.vehicleAnimations.clear(); // 清理动画状态
        
        // Clear 3D vehicles if in 3D mode
        if (this.is3DMode && this.threeJSRenderer && this.threeJSRenderer.clearVehicles) {
            this.threeJSRenderer.clearVehicles();
        }
        
        // Clear vehicle state data
        if (clearState) {
            this.vehicles.clear();
        }
        
        console.log('All vehicle markers and state cleared');
    }
    
    /**
     * Reset simulation state (call before starting new routes)
     */
    resetSimulation() {
        // Stop any running simulation
        if (this.simulationStatus === 'running') {
            this.stopSimulation().catch(e => console.warn('Error stopping simulation:', e));
        }
        
        // Clear all vehicles
        this.clearVehicles(true);
        
        // Reset status
        this.simulationStatus = 'stopped';
        this.onStatusChange({ simulationStatus: 'stopped' });
        this.onVehicleUpdate([]);
        
        console.log('Simulation state reset');
    }

    /**
     * Disconnect and cleanup
     */
    destroy() {
        if (this.socket) {
            this.socket.disconnect();
        }
        if (this._pollingInterval) {
            clearInterval(this._pollingInterval);
        }
        if (this._animationFrame) {
            cancelAnimationFrame(this._animationFrame);
            this._animationFrame = null;
        }
        this.clearVehicles();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VehicleSimulationManager;
}
