# Implementation Plan

- [x] 1. Set up project structure and base files


  - Create directory structure: `src/`, `src/js/`, `src/css/`
  - Create `index.html` with map container and layer control panel
  - Create `src/css/style.css` with base styles
  - Add Leaflet.js CDN references
  - _Requirements: 4.4, 5.1_







- [ ] 2. Implement OSM Parser module
  - [ ] 2.1 Create `src/js/osmParser.js` with XML parsing logic
    - Implement `parse(xmlString)` function to extract bounds, nodes, ways

    - Implement node extraction with id, lat, lon, tags
    - Implement way extraction with id, nodeRefs, tags

    - _Requirements: 1.1, 1.2_
  - [x] 2.2 Implement building and road extraction

    - Filter ways with "building" tag as buildings
    - Filter ways with "highway" tag as roads
    - Convert way nodeRefs to coordinate arrays using nodes map
    - _Requirements: 1.3, 1.4_
  - [ ] 2.3 Implement pretty-print serialization
    - Create `prettyPrint(data)` function for debugging output
    - Support round-trip: prettyPrint then parse should yield equivalent data
    - _Requirements: 1.6_
  - [ ]* 2.4 Write property test for OSM parse round-trip
    - **Property 1: OSM Parse Round-Trip Consistency**
    - **Validates: Requirements 1.6**
  - [x]* 2.5 Write property test for node extraction

    - **Property 2: Node Extraction Completeness**
    - **Validates: Requirements 1.2**

  - [x]* 2.6 Write property test for building extraction





    - **Property 3: Building Extraction by Tag**

    - **Validates: Requirements 1.3**
  - [x]* 2.7 Write property test for road extraction





    - **Property 4: Road Extraction by Tag**
    - **Validates: Requirements 1.4**

- [x] 3. Implement Data Models

  - [ ] 3.1 Create `src/js/models.js` with data structures
    - Define Building class with id, coordinates, tags, name
    - Define Road class with id, coordinates, tags, name, type





    - Define Bounds class with minLat, maxLat, minLon, maxLon
    - _Requirements: 1.2, 1.3, 1.4_


- [ ] 4. Implement Map Controller
  - [ ] 4.1 Create `src/js/mapController.js`
    - Implement `init(containerId)` to create Leaflet map instance
    - Add OpenStreetMap tile layer as base map





    - Implement `fitBounds(bounds)` to auto-center on data
    - Implement `getCenter()` and `getZoom()` methods
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [ ]* 4.2 Write property test for map center calculation
    - **Property 8: Map Center Calculation**

    - **Validates: Requirements 4.1**

- [x] 5. Implement Building Renderer

  - [ ] 5.1 Create `src/js/buildingRenderer.js`
    - Implement `render(building)` to create Leaflet polygon




    - Implement `getStyle(building)` with fill color configuration

    - Implement `getHighlightStyle()` for hover effect
    - Add click handler to show building attributes popup
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [x]* 5.2 Write property test for building coordinate integrity


    - **Property 5: Building Coordinate Integrity**
    - **Validates: Requirements 2.1, 2.2**





- [x] 6. Implement Road Renderer

  - [ ] 6.1 Create `src/js/roadRenderer.js`
    - Implement `render(road)` to create Leaflet polyline
    - Implement `getStyle(road)` with color/width based on highway type
    - Implement `getHighlightStyle()` for hover effect

    - Add click handler to show road name and type popup
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x]* 6.2 Write property test for road coordinate integrity




    - **Property 6: Road Coordinate Integrity**
    - **Validates: Requirements 3.1, 3.2**
  - [ ]* 6.3 Write property test for road style differentiation
    - **Property 7: Road Style Differentiation**
    - **Validates: Requirements 3.3**



- [ ] 7. Implement Layer Controller
  - [ ] 7.1 Create `src/js/layerController.js`
    - Implement `addBuildingLayer(buildings)` to batch add building polygons
    - Implement `addRoadLayer(roads)` to batch add road polylines
    - Implement `toggleLayer(layerName)` to show/hide layers
    - Implement `isLayerVisible(layerName)` to check visibility state
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [ ]* 7.2 Write property test for layer toggle state invariant
    - **Property 9: Layer Toggle State Invariant**
    - **Validates: Requirements 5.4**

- [ ] 8. Implement main application entry point
  - [ ] 8.1 Create `src/js/app.js` as main entry
    - Load OSM file using fetch API
    - Parse OSM data using osmParser
    - Initialize map controller
    - Add building and road layers
    - Set up layer control panel event handlers
    - Implement error handling with user-friendly messages
    - _Requirements: 1.1, 1.5, 5.1_

- [ ] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Integration and final testing
  - [ ] 10.1 Wire up all components in index.html
    - Import all JavaScript modules
    - Initialize application on page load
    - Test with actual OSM data file
    - _Requirements: All_
  - [ ]* 10.2 Write integration tests
    - Test full data flow from OSM file to rendered map
    - Test layer toggle functionality
    - Test error handling scenarios

- [ ] 11. Final Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
