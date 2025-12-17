/**
 * Simulation Control Panel
 * UI component for controlling vehicle simulation.
 */

class SimulationPanel {
    constructor(options = {}) {
        this.containerId = options.containerId || 'simulation-panel';
        this.simulationManager = options.simulationManager;
        this.isRunning = false;
        this.speed = 40;
        this.container = null;
    }

    /**
     * Initialize and render the panel
     */
    init() {
        console.log('SimulationPanel.init() called');
        this.container = document.getElementById(this.containerId);
        console.log('Container found:', this.container);
        if (!this.container) {
            console.log('Creating new container');
            this.container = this._createContainer();
        }
        this.container.className = 'simulation-panel';
        this._render();
        this._bindEvents();
        console.log('SimulationPanel initialized, container:', this.container);
    }

    /**
     * Create container if not exists
     */
    _createContainer() {
        const container = document.createElement('div');
        container.id = this.containerId;
        container.className = 'simulation-panel';
        document.body.appendChild(container);
        return container;
    }

    /**
     * Render panel HTML
     */
    _render() {
        this.container.innerHTML = `
            <div class="panel-header">
                <h3>🚔 巡逻模拟控制</h3>
                <span class="status-indicator" id="sim-status-indicator">●</span>
            </div>
            
            <div class="panel-body">
                <div class="control-group">
                    <label>模拟速度 (km/h)</label>
                    <div class="speed-control">
                        <input type="range" id="speed-slider" min="10" max="120" value="${this.speed}" />
                        <span id="speed-value">${this.speed}</span>
                    </div>
                </div>
                
                <div class="control-group">
                    <label>
                        <input type="checkbox" id="loop-checkbox" checked />
                        循环巡逻
                    </label>
                </div>
                
                <div class="button-group">
                    <button id="btn-optimize" class="btn btn-secondary">
                        📍 优化路线
                    </button>
                    <button id="btn-start" class="btn btn-primary">
                        ▶️ 开始模拟
                    </button>
                    <button id="btn-stop" class="btn btn-danger" disabled>
                        ⏹️ 停止模拟
                    </button>
                </div>
                
                <div class="vehicle-list" id="vehicle-list">
                    <h4>车辆状态</h4>
                    <div id="vehicle-items">
                        <p class="no-vehicles">暂无车辆数据</p>
                    </div>
                </div>
            </div>
            
            <style>
                #simulation-panel.simulation-panel {
                    position: fixed;
                    top: 80px;
                    right: 20px;
                    width: 280px;
                    background: white;
                    border-radius: 8px;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.3);
                    z-index: 9999;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    display: block !important;
                }
                
                .panel-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 12px 16px;
                    background: #2196F3;
                    color: white;
                    border-radius: 8px 8px 0 0;
                }
                
                .panel-header h3 {
                    margin: 0;
                    font-size: 14px;
                }
                
                .status-indicator {
                    font-size: 12px;
                }
                
                .status-indicator.connected { color: #4CAF50; }
                .status-indicator.disconnected { color: #F44336; }
                .status-indicator.running { color: #4CAF50; animation: pulse 1s infinite; }
                
                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.5; }
                }
                
                .panel-body {
                    padding: 16px;
                }
                
                .control-group {
                    margin-bottom: 16px;
                }
                
                .control-group label {
                    display: block;
                    font-size: 12px;
                    color: #666;
                    margin-bottom: 4px;
                }
                
                .speed-control {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                
                .speed-control input[type="range"] {
                    flex: 1;
                }
                
                #speed-value {
                    min-width: 30px;
                    text-align: right;
                    font-weight: bold;
                }
                
                .button-group {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-bottom: 16px;
                }
                
                .btn {
                    padding: 8px 12px;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    transition: background 0.2s;
                }
                
                .btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }
                
                .btn-primary {
                    background: #4CAF50;
                    color: white;
                }
                
                .btn-primary:hover:not(:disabled) {
                    background: #45a049;
                }
                
                .btn-secondary {
                    background: #2196F3;
                    color: white;
                }
                
                .btn-secondary:hover:not(:disabled) {
                    background: #1976D2;
                }
                
                .btn-danger {
                    background: #F44336;
                    color: white;
                }
                
                .btn-danger:hover:not(:disabled) {
                    background: #D32F2F;
                }
                
                .vehicle-list {
                    border-top: 1px solid #eee;
                    padding-top: 12px;
                }
                
                .vehicle-list h4 {
                    margin: 0 0 8px 0;
                    font-size: 12px;
                    color: #666;
                }
                
                .vehicle-item {
                    display: flex;
                    align-items: center;
                    padding: 8px;
                    background: #f5f5f5;
                    border-radius: 4px;
                    margin-bottom: 4px;
                    font-size: 12px;
                }
                
                .vehicle-item .status-dot {
                    width: 8px;
                    height: 8px;
                    border-radius: 50%;
                    margin-right: 8px;
                }
                
                .vehicle-item .status-dot.patrolling { background: #4CAF50; }
                .vehicle-item .status-dot.at_waypoint { background: #2196F3; }
                .vehicle-item .status-dot.idle { background: #9E9E9E; }
                .vehicle-item .status-dot.completed { background: #FF9800; }
                
                .vehicle-item .info {
                    flex: 1;
                }
                
                .vehicle-item .speed {
                    color: #666;
                }
                
                .no-vehicles {
                    color: #999;
                    font-size: 12px;
                    text-align: center;
                    padding: 16px;
                }
            </style>
        `;
    }

    /**
     * Bind event handlers
     */
    _bindEvents() {
        // Speed slider
        const speedSlider = document.getElementById('speed-slider');
        const speedValue = document.getElementById('speed-value');
        speedSlider.addEventListener('input', (e) => {
            this.speed = parseInt(e.target.value);
            speedValue.textContent = this.speed;
        });

        // Optimize button
        document.getElementById('btn-optimize').addEventListener('click', () => {
            this._optimizeRoutes();
        });

        // Start button
        document.getElementById('btn-start').addEventListener('click', () => {
            this._startSimulation();
        });

        // Stop button
        document.getElementById('btn-stop').addEventListener('click', () => {
            this._stopSimulation();
        });

        // Listen for simulation manager updates
        if (this.simulationManager) {
            this.simulationManager.onStatusChange = (status) => {
                this._updateStatus(status);
            };
            this.simulationManager.onVehicleUpdate = (vehicles) => {
                this._updateVehicleList(vehicles);
            };
        }
    }

    /**
     * Optimize routes
     */
    async _optimizeRoutes() {
        const btn = document.getElementById('btn-optimize');
        btn.disabled = true;
        btn.textContent = '⏳ 优化中...';

        try {
            if (this.simulationManager) {
                await this.simulationManager.optimizeRoutes({
                    numVehicles: 3,
                    algorithm: 'vrp'
                });
                alert('路线优化完成！');
            }
        } catch (error) {
            alert('路线优化失败: ' + error.message);
        } finally {
            btn.disabled = false;
            btn.textContent = '📍 优化路线';
        }
    }

    /**
     * Start simulation
     */
    async _startSimulation() {
        const btnStart = document.getElementById('btn-start');
        const btnStop = document.getElementById('btn-stop');
        const loop = document.getElementById('loop-checkbox').checked;

        btnStart.disabled = true;

        try {
            if (this.simulationManager) {
                await this.simulationManager.startSimulation({
                    speed: this.speed,
                    loop: loop
                });
                this.isRunning = true;
                btnStop.disabled = false;
            }
        } catch (error) {
            alert('启动模拟失败: ' + error.message);
            btnStart.disabled = false;
        }
    }

    /**
     * Stop simulation
     */
    async _stopSimulation() {
        const btnStart = document.getElementById('btn-start');
        const btnStop = document.getElementById('btn-stop');

        btnStop.disabled = true;

        try {
            if (this.simulationManager) {
                await this.simulationManager.stopSimulation();
                this.isRunning = false;
                btnStart.disabled = false;
            }
        } catch (error) {
            alert('停止模拟失败: ' + error.message);
            btnStop.disabled = false;
        }
    }

    /**
     * Update status indicator
     */
    _updateStatus(status) {
        const indicator = document.getElementById('sim-status-indicator');
        const btnStart = document.getElementById('btn-start');
        const btnStop = document.getElementById('btn-stop');

        if (status.simulationStatus === 'running') {
            indicator.className = 'status-indicator running';
            btnStart.disabled = true;
            btnStop.disabled = false;
        } else if (status.simulationStatus === 'stopped') {
            indicator.className = 'status-indicator disconnected';
            btnStart.disabled = false;
            btnStop.disabled = true;
        }

        if (status.connected !== undefined) {
            indicator.className = status.connected ? 
                'status-indicator connected' : 'status-indicator disconnected';
        }
    }

    /**
     * Update vehicle list
     */
    _updateVehicleList(vehicles) {
        const container = document.getElementById('vehicle-items');
        
        if (!vehicles || vehicles.length === 0) {
            container.innerHTML = '<p class="no-vehicles">暂无车辆数据</p>';
            return;
        }

        container.innerHTML = vehicles.map(v => `
            <div class="vehicle-item">
                <span class="status-dot ${v.status}"></span>
                <span class="info">车辆 #${v.vehicle_id}</span>
                <span class="speed">${v.speed.toFixed(0)} km/h</span>
            </div>
        `).join('');
    }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SimulationPanel;
}
