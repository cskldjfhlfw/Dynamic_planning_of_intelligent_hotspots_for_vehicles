/**
 * 数据管理模块 - 现代化UI版本
 * 处理犯罪数据的增删改查和UI交互
 */

class DataManager {
    constructor(apiService) {
        this.apiService = apiService;
        this.currentPage = 1;
        this.pageSize = 12;
        this.currentFilter = '';
        this.totalRecords = 0;
        this.totalPages = 1;
        this.currentPanel = 'analysis';
        
        this.initEventListeners();
        this.initSliderSync();
    }
    
    /**
     * 初始化事件监听器
     */
    initEventListeners() {
        // 页面导航切换
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const page = e.currentTarget.dataset.page;
                this.switchPage(page);
            });
        });
        
        // 工具栏按钮
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const panel = e.currentTarget.dataset.panel;
                this.togglePanel(panel);
            });
        });
        
        // 面板关闭按钮
        const panelClose = document.getElementById('panelClose');
        if (panelClose) {
            panelClose.addEventListener('click', () => this.closePanel());
        }
        
        // 数据操作按钮
        const refreshBtn = document.getElementById('refreshDataBtn');
        const exportBtn = document.getElementById('exportDataBtn');
        const clearAllBtn = document.getElementById('clearAllBtn');
        const filterBtn = document.getElementById('filterBtn');
        const prevPageBtn = document.getElementById('prevPageBtn');
        const nextPageBtn = document.getElementById('nextPageBtn');
        
        if (refreshBtn) refreshBtn.addEventListener('click', () => this.refreshData());
        if (exportBtn) exportBtn.addEventListener('click', () => this.exportData());
        if (clearAllBtn) clearAllBtn.addEventListener('click', () => this.clearAllData());
        if (filterBtn) filterBtn.addEventListener('click', () => this.applyFilter());
        if (prevPageBtn) prevPageBtn.addEventListener('click', () => this.prevPage());
        if (nextPageBtn) nextPageBtn.addEventListener('click', () => this.nextPage());
        
        // 类型筛选下拉框变化
        const typeFilter = document.getElementById('typeFilter');
        if (typeFilter) {
            typeFilter.addEventListener('change', () => this.applyFilter());
        }
    }
    
    /**
     * 初始化滑块同步
     */
    initSliderSync() {
        // 犯罪数量滑块
        const crimeSlider = document.getElementById('crimeCountSlider');
        const crimeInput = document.getElementById('crimeCount');
        if (crimeSlider && crimeInput) {
            crimeSlider.addEventListener('input', () => {
                crimeInput.value = crimeSlider.value;
            });
            crimeInput.addEventListener('change', () => {
                crimeSlider.value = crimeInput.value;
            });
        }
        
        // 车辆数量滑块
        const vehicleSlider = document.getElementById('vehicleCountSlider');
        const vehicleInput = document.getElementById('vehicleCount');
        if (vehicleSlider && vehicleInput) {
            vehicleSlider.addEventListener('input', () => {
                vehicleInput.value = vehicleSlider.value;
            });
            vehicleInput.addEventListener('change', () => {
                vehicleSlider.value = vehicleInput.value;
            });
        }
    }
    
    /**
     * 切换面板
     */
    togglePanel(panelName) {
        const sidebarPanel = document.getElementById('sidebarPanel');
        const panelTitle = document.getElementById('panelTitle');
        
        // 更新工具栏按钮状态
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.panel === panelName);
        });
        
        // 如果点击的是当前面板，则关闭
        if (this.currentPanel === panelName && sidebarPanel.classList.contains('expanded')) {
            this.closePanel();
            return;
        }
        
        // 隐藏所有面板内容
        document.querySelectorAll('.panel-content').forEach(content => {
            content.style.display = 'none';
        });
        
        // 显示目标面板
        const targetPanel = document.getElementById(panelName + 'Panel');
        if (targetPanel) {
            targetPanel.style.display = 'block';
        }
        
        // 更新标题
        const titles = {
            'layers': '图层控制',
            'analysis': '犯罪分析',
            'stats': '统计信息',
            'simulation': '巡逻模拟'
        };
        if (panelTitle) {
            panelTitle.textContent = titles[panelName] || panelName;
        }
        
        // 展开面板
        sidebarPanel.classList.add('expanded');
        this.currentPanel = panelName;
    }
    
    /**
     * 关闭面板
     */
    closePanel() {
        const sidebarPanel = document.getElementById('sidebarPanel');
        sidebarPanel.classList.remove('expanded');
        
        // 取消工具栏按钮激活状态
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.classList.remove('active');
        });
    }
    
    /**
     * 切换页面
     */
    switchPage(pageName) {
        // 更新导航按钮状态
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.page === pageName);
        });
        
        // 更新页面显示
        document.querySelectorAll('.page-container').forEach(page => {
            page.classList.remove('active');
        });
        
        const targetPage = document.getElementById(pageName + 'Page');
        if (targetPage) {
            targetPage.classList.add('active');
        }
        
        // 切换到数据管理页面时刷新数据
        if (pageName === 'data') {
            this.refreshData();
        }
    }
    
    /**
     * 刷新数据
     */
    async refreshData() {
        try {
            const stats = await this.apiService.getCrimeStatistics();
            this.updateStatistics(stats);
            await this.loadRecords();
        } catch (error) {
            console.error('刷新数据失败:', error);
        }
    }
    
    /**
     * 更新统计信息显示
     */
    updateStatistics(stats) {
        // 数据管理页面的统计
        const totalRecordsEl = document.getElementById('totalRecords');
        const totalHotspotsEl = document.getElementById('totalHotspots');
        const typeDistributionEl = document.getElementById('typeDistribution');
        
        if (totalRecordsEl) totalRecordsEl.textContent = stats.total || 0;
        if (totalHotspotsEl) totalHotspotsEl.textContent = stats.hotspot_count || 0;
        
        // 地图页面的统计
        const crimeTotalEl = document.getElementById('crimeTotal');
        if (crimeTotalEl) crimeTotalEl.textContent = stats.total || 0;
        
        this.totalRecords = stats.total || 0;
        
        // 更新类型分布
        if (typeDistributionEl && stats.type_distribution) {
            const typeNames = {
                'theft': '盗窃',
                'robbery': '抢劫',
                'assault': '袭击',
                'burglary': '入室盗窃',
                'vandalism': '破坏',
                'fraud': '诈骗'
            };
            
            let html = '';
            for (const [type, count] of Object.entries(stats.type_distribution)) {
                html += `
                    <div class="type-item">
                        <span class="type-name">${typeNames[type] || type}</span>
                        <span class="type-count">${count}</span>
                    </div>
                `;
            }
            typeDistributionEl.innerHTML = html || '<div class="empty-hint">暂无数据</div>';
        }
    }
    
    /**
     * 加载记录列表
     */
    async loadRecords() {
        try {
            const params = {
                page: this.currentPage,
                page_size: this.pageSize
            };
            
            if (this.currentFilter) {
                params.type = this.currentFilter;
            }
            
            const result = await this.apiService.getCrimeRecords(params);
            this.renderTable(result.records);
            this.updatePagination(result.total);
        } catch (error) {
            console.error('加载记录失败:', error);
            this.renderEmptyTable('加载失败，请重试');
        }
    }
    
    /**
     * 渲染数据表格
     */
    renderTable(records) {
        const tbody = document.getElementById('crimeDataBody');
        if (!tbody) return;
        
        if (!records || records.length === 0) {
            this.renderEmptyTable();
            return;
        }
        
        const typeNames = {
            'theft': '盗窃',
            'robbery': '抢劫',
            'assault': '袭击',
            'burglary': '入室盗窃',
            'vandalism': '破坏',
            'fraud': '诈骗'
        };
        
        let html = '';
        records.forEach(record => {
            const typeName = typeNames[record.crime_type] || record.crime_type;
            const timestamp = new Date(record.timestamp).toLocaleString('zh-CN');
            const location = `${record.offset_lat.toFixed(4)}, ${record.offset_lon.toFixed(4)}`;
            
            html += `
                <tr>
                    <td>${record.id}</td>
                    <td>${typeName}</td>
                    <td>${location}</td>
                    <td>${timestamp}</td>
                    <td><span class="severity-badge severity-${record.severity}">等级 ${record.severity}</span></td>
                    <td><button class="action-btn-small" onclick="dataManager.locateOnMap(${record.offset_lat}, ${record.offset_lon})">📍 定位</button></td>
                </tr>
            `;
        });
        
        tbody.innerHTML = html;
    }
    
    /**
     * 渲染空表格
     */
    renderEmptyTable(message) {
        const tbody = document.getElementById('crimeDataBody');
        if (tbody) {
            tbody.innerHTML = `
                <tr class="empty-row">
                    <td colspan="6">
                        <div class="empty-state">
                            <span class="empty-icon">📭</span>
                            <p>${message || '暂无数据'}</p>
                            <small>请先在地图页面生成犯罪数据</small>
                        </div>
                    </td>
                </tr>
            `;
        }
    }
    
    /**
     * 更新分页控件
     */
    updatePagination(total) {
        this.totalPages = Math.max(1, Math.ceil(total / this.pageSize));
        
        const currentPageEl = document.getElementById('currentPage');
        const totalPagesEl = document.getElementById('totalPages');
        const prevBtn = document.getElementById('prevPageBtn');
        const nextBtn = document.getElementById('nextPageBtn');
        
        if (currentPageEl) currentPageEl.textContent = this.currentPage;
        if (totalPagesEl) totalPagesEl.textContent = this.totalPages;
        if (prevBtn) prevBtn.disabled = this.currentPage <= 1;
        if (nextBtn) nextBtn.disabled = this.currentPage >= this.totalPages;
    }
    
    prevPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.loadRecords();
        }
    }
    
    nextPage() {
        if (this.currentPage < this.totalPages) {
            this.currentPage++;
            this.loadRecords();
        }
    }
    
    applyFilter() {
        const typeFilter = document.getElementById('typeFilter');
        this.currentFilter = typeFilter ? typeFilter.value : '';
        this.currentPage = 1;
        this.loadRecords();
    }
    
    /**
     * 在地图上定位
     */
    locateOnMap(lat, lon) {
        this.switchPage('map');
        if (typeof MapController !== 'undefined' && MapController.panTo) {
            MapController.panTo(lat, lon, 17);
        }
    }
    
    /**
     * 清除所有数据
     */
    async clearAllData() {
        if (!confirm('确定要清除所有犯罪数据吗？此操作不可恢复。')) {
            return;
        }
        
        try {
            await this.apiService.deleteCrimeRecords();
            this.refreshData();
            
            if (typeof CrimeLayerRenderer !== 'undefined') {
                CrimeLayerRenderer.clearAll();
            }
            
            const crimeTotalEl = document.getElementById('crimeTotal');
            const hotspotTotalEl = document.getElementById('hotspotTotal');
            if (crimeTotalEl) crimeTotalEl.textContent = '0';
            if (hotspotTotalEl) hotspotTotalEl.textContent = '0';
            
            alert('数据已清除');
        } catch (error) {
            console.error('清除数据失败:', error);
            alert('清除失败: ' + error.message);
        }
    }
    
    /**
     * 导出数据
     */
    async exportData() {
        try {
            const result = await this.apiService.getCrimeRecords({ page: 1, page_size: 10000 });
            const records = result.records;
            
            if (!records || records.length === 0) {
                alert('没有数据可导出');
                return;
            }
            
            const headers = ['ID', '类型', '原始纬度', '原始经度', '偏移纬度', '偏移经度', '时间', '严重程度'];
            const rows = records.map(r => [
                r.id, r.crime_type, r.original_lat, r.original_lon,
                r.offset_lat, r.offset_lon, r.timestamp, r.severity
            ]);
            
            const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
            
            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `crime_data_${new Date().toISOString().slice(0,10)}.csv`;
            link.click();
            
            alert('数据导出成功');
        } catch (error) {
            console.error('导出数据失败:', error);
            alert('导出失败: ' + error.message);
        }
    }
    
    /**
     * 更新热点数量显示
     */
    updateHotspotCount(count) {
        const totalHotspotsEl = document.getElementById('totalHotspots');
        const hotspotTotalEl = document.getElementById('hotspotTotal');
        
        if (totalHotspotsEl) totalHotspotsEl.textContent = count;
        if (hotspotTotalEl) hotspotTotalEl.textContent = count;
    }
}

// 全局实例
let dataManager = null;
