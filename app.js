/**
 * CertiGen - Automatic Certificate Generator Client-Side Logic
 */

// Application State
const state = {
    templateImage: null,      // Image object of the certificate
    templateWidth: 0,         // Native image width
    templateHeight: 0,        // Native image height
    templateIsPDF: false,     // Tracks if the template is a PDF
    csvData: [],              // Row objects from PapaParse
    csvHeaders: [],           // Headers/columns from CSV
    elements: {},             // Map of header -> customization object
    activeHeader: null,       // Name of currently selected CSV header
    previewIndex: 0,          // Currently previewed CSV row index
    attendanceData: [],       // Raw attendance rows
    evaluationData: [],       // Raw evaluation rows
    cleanedParticipants: [],  // Deduplicated name/email array
    duplicatesLog: [],        // Records of duplicates found
    currentStep: 1,           // Active stepper step (1, 2, or 3)
    previewActiveTab: 'unique', // Active dashboard preview tab ('unique' or 'completed')
    organizerFiles: [],       // Existing certificate files to rename
    organizerRows: [],        // CSV rows containing target filenames
    organizerHeaders: [],     // CSV headers for organizer filename selection
    footTrafficData: []       // Foot traffic CSV rows
};

const procurementRequirements = {
    'honoraria-rp': {
        title: 'Honoraria of Resource Person',
        items: [
            'APP/PPMP validation',
            'Activity design',
            'Purchase Request',
            'Obligation Request Status (ORS)',
            'Disbursement Voucher',
            'Detailed Course Outline/Module/Program',
            'Special Office Order for designation as RP for the training with authority to collect honoraria',
            'Invitation Letter to RP /Service Agreement (notarized)',
            'Terminal Report (RP)',
            'Activity Design',
            'Daily Time Record',
            'Curriculum Vitae',
            "Post Assessment/Evaluation Report of RP's performance",
            'Other Documents deemed necessary by Accountant :'
        ]
    }
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    setupCleanerHandlers();
    setupUploadHandlers();
    setupStylingHandlers();
    setupNavigationHandlers();
    setupGenerationHandlers();
    setupOrganizerHandlers();
    setupProcurementHandlers();
    
    // Initialize Lucide Icons
    lucide.createIcons();
});

// ==========================================
// 1. Upload & Parsing Logic
// ==========================================

function setupUploadHandlers() {
    // 1.1 Template Upload
    const templateDropzone = document.getElementById('template-dropzone');
    const templateInput = document.getElementById('template-input');
    
    templateDropzone.addEventListener('click', () => templateInput.click());
    
    templateDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        templateDropzone.classList.add('dragover');
    });
    
    templateDropzone.addEventListener('dragleave', () => {
        templateDropzone.classList.remove('dragover');
    });
    
    templateDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        templateDropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleTemplateFile(e.dataTransfer.files[0]);
        }
    });
    
    templateInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleTemplateFile(e.target.files[0]);
        }
    });

    // 1.2 CSV Upload
    const csvDropzone = document.getElementById('csv-dropzone');
    const csvInput = document.getElementById('csv-input');
    
    csvDropzone.addEventListener('click', () => csvInput.click());
    
    csvDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        csvDropzone.classList.add('dragover');
    });
    
    csvDropzone.addEventListener('dragleave', () => {
        csvDropzone.classList.remove('dragover');
    });
    
    csvDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        csvDropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleCSVFile(e.dataTransfer.files[0]);
        }
    });
    
    csvInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleCSVFile(e.target.files[0]);
        }
    });

    // 1.3 Load Demo Handler
    document.getElementById('btn-load-demo').addEventListener('click', loadDemoData);
}

function handleTemplateFile(file) {
    const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    
    if (!isPDF && !file.type.match('image.*')) {
        showToast('Please upload a valid image (PNG/JPG) or PDF file', 'error');
        return;
    }
    
    if (isPDF) {
        if (typeof pdfjsLib === 'undefined') {
            showToast('PDF rendering engine not loaded yet. Try again in a moment.', 'error');
            return;
        }
        
        // Configure PDF.js Worker
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        
        const reader = new FileReader();
        reader.onload = function(e) {
            const typedarray = new Uint8Array(e.target.result);
            
            // Set dynamic visual status inside dropzone
            const dropzoneText = document.querySelector('#template-dropzone p');
            const originalText = dropzoneText.textContent;
            dropzoneText.textContent = 'Rendering PDF page...';
            
            pdfjsLib.getDocument({ data: typedarray }).promise.then(function(pdf) {
                return pdf.getPage(1); // load page 1 as template
            }).then(function(page) {
                // Render page onto canvas at 2.5x resolution to make it super crisp for templates
                const scale = 2.5;
                const viewport = page.getViewport({ scale: scale });
                
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const context = canvas.getContext('2d');
                
                const renderContext = {
                    canvasContext: context,
                    viewport: viewport
                };
                
                return page.render(renderContext).promise.then(() => canvas);
            }).then(function(canvas) {
                const img = new Image();
                img.onload = function() {
                    state.templateImage = img;
                    state.templateWidth = img.naturalWidth;
                    state.templateHeight = img.naturalHeight;
                    state.templateIsPDF = true;
                    
                    // Show in preview container
                    const previewImg = document.getElementById('certificate-image-preview');
                    previewImg.src = img.src;
                    
                    document.getElementById('empty-workspace-state').classList.add('hidden');
                    document.getElementById('canvas-container').classList.remove('hidden');
                    document.getElementById('workspace-help-tip').classList.remove('hidden');
                    
                    // File Badge
                    const badge = document.getElementById('template-file-badge');
                    const filename = document.getElementById('template-filename');
                    filename.textContent = file.name;
                    badge.classList.remove('hidden');
                    
                    dropzoneText.textContent = originalText;
                    showToast('PDF template loaded successfully!', 'success');
                    
                    if (state.csvData.length > 0) {
                        setupDefaultElements();
                        populateDropdowns();
                        setupPreviewControls();
                    }
                    checkSetupState();
                };
                img.src = canvas.toDataURL('image/png');
            }).catch(function(err) {
                console.error(err);
                dropzoneText.textContent = originalText;
                showToast('Failed to parse PDF file template', 'error');
            });
        };
        reader.readAsArrayBuffer(file);
        
    } else {
        // Standard Image Reader
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = new Image();
            img.onload = function() {
                state.templateImage = img;
                state.templateWidth = img.naturalWidth;
                state.templateHeight = img.naturalHeight;
                state.templateIsPDF = false;
                
                // Show preview
                const previewImg = document.getElementById('certificate-image-preview');
                previewImg.src = img.src;
                
                document.getElementById('empty-workspace-state').classList.add('hidden');
                document.getElementById('canvas-container').classList.remove('hidden');
                document.getElementById('workspace-help-tip').classList.remove('hidden');
                
                // Badge
                const badge = document.getElementById('template-file-badge');
                const filename = document.getElementById('template-filename');
                filename.textContent = file.name;
                badge.classList.remove('hidden');
                
                showToast('Template image loaded successfully!', 'success');
                
                if (state.csvData.length > 0) {
                    setupDefaultElements();
                    populateDropdowns();
                    setupPreviewControls();
                }
                checkSetupState();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }
}

function handleCSVFile(file) {
    if (!file.name.endsWith('.csv')) {
        showToast('Please upload a valid CSV file', 'error');
        return;
    }
    
    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            if (results.errors.length > 0) {
                showToast('Error parsing CSV file', 'error');
                console.error(results.errors);
                return;
            }
            if (results.data.length === 0) {
                showToast('CSV is empty or missing data rows', 'error');
                return;
            }
            
            state.csvData = results.data;
            state.csvHeaders = Object.keys(results.data[0]);
            state.previewIndex = 0;
            
            // Update file badge
            const badge = document.getElementById('csv-file-badge');
            const filename = document.getElementById('csv-filename');
            filename.textContent = file.name;
            badge.classList.remove('hidden');
            
            showToast(`Successfully loaded ${state.csvData.length} records!`, 'success');
            
            if (state.templateImage) {
                setupDefaultElements();
                populateDropdowns();
                setupPreviewControls();
            }
            
            checkSetupState();
        }
    });
}

function loadDemoData() {
    const btn = document.getElementById('btn-load-demo');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin" style="width:14px;height:14px;vertical-align:middle;margin-right:0.25rem;"></i> Generating Demo...';
    lucide.createIcons({ node: btn });
    
    // Create high-res A4 Horizontal demo template
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 1414;
    const ctx = canvas.getContext('2d');
    
    // 1. Dark Blue Gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, 2000, 1414);
    bgGrad.addColorStop(0, '#0a0b12');
    bgGrad.addColorStop(1, '#020306');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 2000, 1414);
    
    // 2. Neon grid pattern (subtle)
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 100; x < 2000; x += 100) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 1414);
        ctx.stroke();
    }
    for (let y = 100; y < 1414; y += 100) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(2000, y);
        ctx.stroke();
    }
    
    // 3. Elegant border lines
    // Outer Border (Cyan/Violet neon gradient)
    const borderGrad = ctx.createLinearGradient(0, 0, 2000, 1414);
    borderGrad.addColorStop(0, '#06b6d4'); // Cyan
    borderGrad.addColorStop(0.5, '#8b5cf6'); // Violet
    borderGrad.addColorStop(1, '#ec4899'); // Pink
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 16;
    ctx.strokeRect(50, 50, 1900, 1314);
    
    // Inner Border (Gold thin line)
    ctx.strokeStyle = '#f59e0b'; // Gold
    ctx.lineWidth = 3;
    ctx.strokeRect(80, 80, 1840, 1254);
    
    // 4. Abstract Corner Accents
    ctx.fillStyle = 'rgba(6, 182, 212, 0.1)'; // Cyan
    ctx.beginPath(); ctx.arc(80, 80, 120, 0, Math.PI / 2); ctx.lineTo(80, 80); ctx.fill();
    ctx.beginPath(); ctx.arc(1920, 80, 120, Math.PI / 2, Math.PI); ctx.lineTo(1920, 80); ctx.fill();
    ctx.beginPath(); ctx.arc(80, 1334, 120, Math.PI * 1.5, 0); ctx.lineTo(80, 1334); ctx.fill();
    ctx.beginPath(); ctx.arc(1920, 1334, 120, Math.PI, Math.PI * 1.5); ctx.lineTo(1920, 1334); ctx.fill();
    
    // 5. Static Text Titles
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Title
    ctx.font = 'bold 80px Cinzel, serif';
    ctx.fillStyle = '#f59e0b'; // Gold
    ctx.fillText('CERTIFICATE OF RECOGNITION', 1000, 260);
    
    // Sub-header
    ctx.font = '40px Montserrat, sans-serif';
    ctx.fillStyle = '#94a3b8'; // Slate-400
    ctx.fillText('THIS CERTIFICATE IS PROUDLY PRESENTED TO', 1000, 420);
    
    // For outstanding presentation
    ctx.font = 'italic 34px Playfair Display, Georgia, serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('in recognition of outstanding achievement, dedication, and leadership in the program.', 1000, 780);
    
    // Signatures placeholders
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 2;
    // Director Line
    ctx.beginPath(); ctx.moveTo(400, 1150); ctx.lineTo(800, 1150); ctx.stroke();
    ctx.font = '30px Montserrat, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('EXECUTIVE DIRECTOR', 600, 1190);
    
    // Registrar Line
    ctx.beginPath(); ctx.moveTo(1200, 1150); ctx.lineTo(1600, 1150); ctx.stroke();
    ctx.fillText('HEAD REGISTRAR', 1400, 1190);
    
    // Convert to Image source
    const img = new Image();
    img.onload = function() {
        state.templateImage = img;
        state.templateWidth = img.naturalWidth;
        state.templateHeight = img.naturalHeight;
        state.templateIsPDF = false;
        
        // Show in UI
        const previewImg = document.getElementById('certificate-image-preview');
        previewImg.src = img.src;
        
        document.getElementById('empty-workspace-state').classList.add('hidden');
        document.getElementById('canvas-container').classList.remove('hidden');
        document.getElementById('workspace-help-tip').classList.remove('hidden');
        
        // File badges
        const templateBadge = document.getElementById('template-file-badge');
        document.getElementById('template-filename').textContent = "demo_template_neon.png";
        templateBadge.classList.remove('hidden');
        
        // Set Demo CSV Data
        state.csvData = [
            { Name: "Alexander Mercer", Award: "Outstanding Software Architect", Date: "May 27, 2026" },
            { Name: "Dr. Sarah Connor", Award: "Pioneer in Cybernetic Systems", Date: "May 27, 2026" },
            { Name: "Bruce Wayne", Award: "Excellence in Philanthropy & Leadership", Date: "May 27, 2026" },
            { Name: "Princess Diana", Award: "Global Diplomacy & Impact Award", Date: "May 27, 2026" }
        ];
        state.csvHeaders = ["Name", "Award", "Date"];
        state.previewIndex = 0;
        
        const csvBadge = document.getElementById('csv-file-badge');
        document.getElementById('csv-filename').textContent = "demo_recipients.csv";
        csvBadge.classList.remove('hidden');
        
        // Configure specific coordinates for the demo to look pristine
        state.elements = {
            Name: {
                x: 50,
                y: 41, // positioned directly over the presentation line
                fontFamily: "'Great Vibes', cursive",
                fontSize: 120, // large calligraphic size
                color: '#f59e0b', // gold name
                align: 'center',
                bold: false,
                italic: false,
                textCase: 'proper'
            },
            Award: {
                x: 50,
                y: 69, // positioned below presented to
                fontFamily: "'Cinzel', serif",
                fontSize: 54,
                color: '#38bdf8', // Cyan award text
                align: 'center',
                bold: true,
                italic: false,
                textCase: 'proper'
            },
            Date: {
                x: 50,
                y: 91, // positioned at the bottom center
                fontFamily: "'Outfit', sans-serif",
                fontSize: 34,
                color: '#e2e8f0', // soft white
                align: 'center',
                bold: false,
                italic: true,
                textCase: 'proper'
            }
        };
        
        populateDropdowns();
        setupPreviewControls();
        checkSetupState();
        
        btn.disabled = false;
        btn.innerHTML = originalText;
        lucide.createIcons({ node: btn });
        
        showToast('Demo data loaded successfully! Drag elements to test.', 'success');
    };
    img.src = canvas.toDataURL('image/png');
}

// Helper utility to format text case dynamically
function formatTextCase(text, caseType) {
    const str = String(text || '');
    if (caseType === 'upper') {
        return str.toUpperCase();
    }
    if (caseType === 'lower') {
        return str.toLowerCase();
    }
    if (caseType === 'proper') {
        return str.trim()
            .replace(/\s+/g, ' ')
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');
    }
    return str;
}

// Generates a base64 encoded QR Code data URL using QRious
function generateQRBase64(text, size) {
    if (typeof QRious === 'undefined') {
        // Fallback svg data URI if QRious is not loaded yet
        return 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="white"/><rect x="10" y="10" width="30" height="30" fill="black"/><rect x="60" y="10" width="30" height="30" fill="black"/><rect x="10" y="60" width="30" height="30" fill="black"/><rect x="60" y="60" width="30" height="30" fill="black"/></svg>';
    }
    try {
        const qr = new QRious({
            value: text || 'CertiGen Verification',
            size: size || 150,
            level: 'H'
        });
        return qr.toDataURL();
    } catch (err) {
        console.error('QR code generation error:', err);
        return '';
    }
}

// Resolves a template text by interpolating {{FieldName}} placeholders for a given record row
function getQRContent(index) {
    const config = state.elements['_qrcode'];
    if (!config) return '';
    
    let template = config.contentTemplate || '';
    const row = state.csvData[index] || {};
    
    let resolvedText = template;
    const matches = template.match(/\{\{([^}]+)\}\}/g);
    if (matches) {
        matches.forEach(match => {
            const fieldName = match.replace(/\{\{|\}\}/g, '').trim();
            let val = '';
            
            // Check direct row properties
            if (row[fieldName] !== undefined) {
                val = row[fieldName];
            } 
            // Fallback to rawData for Step 1 cleaned participants
            else if (row.rawData && row.rawData[fieldName] !== undefined) {
                val = row.rawData[fieldName];
            }
            
            resolvedText = resolvedText.replace(match, val);
        });
    }
    return resolvedText;
}

// Configures default coordinates and sizes for text layers (defaults to name field only)
function setupDefaultElements() {
    const defaultFontSize = state.templateHeight ? Math.round(state.templateHeight * 0.05) : 60;
    
    // Clear existing configurations
    state.elements = {};
    state.activeHeader = null;
    
    // Find primary column containing 'name'
    let primaryHeader = state.csvHeaders.find(h => {
        const lower = h.toLowerCase();
        return lower.includes('fullname') || lower.includes('full_name') || lower.includes('name');
    });
    
    // Fallback to first column if no name field found
    if (!primaryHeader && state.csvHeaders.length > 0) {
        primaryHeader = state.csvHeaders[0];
    }
    
    if (primaryHeader) {
        state.elements[primaryHeader] = {
            x: 50,
            y: 50, // center
            fontFamily: "'Montserrat', sans-serif",
            fontSize: defaultFontSize,
            color: '#111827',
            align: 'center',
            bold: false,
            italic: false,
            textCase: 'proper'
        };
        state.activeHeader = primaryHeader;
    }
}

function populateDropdowns() {
    // 1. Field selector for customization panel (only visible ones)
    const fieldSelector = document.getElementById('field-selector');
    fieldSelector.innerHTML = '';
    
    const visibleHeaders = Object.keys(state.elements);
    visibleHeaders.forEach(header => {
        const option = document.createElement('option');
        option.value = header;
        option.textContent = header === '_qrcode' ? '[QR Code]' : header;
        fieldSelector.appendChild(option);
    });

    // 2. Filename selector for export (can choose any column)
    const filenameSelector = document.getElementById('filename-selector');
    filenameSelector.innerHTML = '';
    state.csvHeaders.forEach(header => {
        const option = document.createElement('option');
        option.value = header;
        option.textContent = header;
        filenameSelector.appendChild(option);
    });
    
    // Try to auto-select column containing "name" for target filename
    const nameHeader = state.csvHeaders.find(h => {
        const l = h.toLowerCase();
        return l.includes('fullname') || l.includes('full_name') || l.includes('name');
    });
    
    if (nameHeader) {
        filenameSelector.value = nameHeader;
    } else if (state.csvHeaders.length > 0) {
        filenameSelector.value = state.csvHeaders[0];
    }
}

function renderLayerManager() {
    const listContainer = document.getElementById('layer-manager-list');
    if (!listContainer) return;
    
    listContainer.innerHTML = '';
    const defaultFontSize = state.templateHeight ? Math.round(state.templateHeight * 0.05) : 60;
    
    state.csvHeaders.forEach(header => {
        const isVisible = state.elements[header] !== undefined;
        
        const item = document.createElement('div');
        item.className = `layer-item ${isVisible ? 'active' : ''}`;
        item.dataset.header = header;
        
        if (state.activeHeader === header && isVisible) {
            item.style.borderColor = 'var(--primary)';
            item.style.boxShadow = '0 0 8px var(--primary-glow)';
        }
        
        // Select item on click if active
        item.addEventListener('click', () => {
            if (isVisible) {
                selectField(header);
            }
        });
        
        const nameSpan = document.createElement('span');
        nameSpan.className = 'layer-item-name';
        
        const iconName = isVisible ? 'eye' : 'eye-off';
        nameSpan.innerHTML = `<i data-lucide="${iconName}"></i> ${header}`;
        item.appendChild(nameSpan);
        
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'layer-actions';
        
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'layer-btn';
        toggleBtn.type = 'button';
        toggleBtn.style.color = isVisible ? 'var(--text-main)' : 'var(--text-muted)';
        toggleBtn.title = isVisible ? 'Hide field from template' : 'Place field on template';
        toggleBtn.innerHTML = `<i data-lucide="${isVisible ? 'eye-off' : 'eye'}"></i>`;
        
        toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // prevent selection trigger
            
            if (isVisible) {
                // Hide: delete configuration
                delete state.elements[header];
                
                // If it was the active field, select another active one
                if (state.activeHeader === header) {
                    const remaining = Object.keys(state.elements);
                    if (remaining.length > 0) {
                        selectField(remaining[0]);
                    } else {
                        state.activeHeader = null;
                        document.getElementById('field-selector').innerHTML = '';
                    }
                }
            } else {
                // Show: initialize configuration
                const visibleCount = Object.keys(state.elements).length;
                state.elements[header] = {
                    x: 50,
                    y: 35 + (visibleCount * 12) % 60, // offset staggered coordinate
                    fontFamily: "'Montserrat', sans-serif",
                    fontSize: defaultFontSize,
                    color: '#111827',
                    align: 'center',
                    bold: false,
                    italic: false,
                    textCase: 'proper'
                };
                selectField(header);
            }
            
            // Sync all components
            populateDropdowns();
            renderLayerManager();
            updateWorkspaceOverlays();
        });
        
        actionsDiv.appendChild(toggleBtn);
        item.appendChild(actionsDiv);
        listContainer.appendChild(item);
    });
    
    // Special entry for QR Code
    if (state.csvHeaders.length > 0) {
        const qrHeader = '_qrcode';
        const isQRVisible = state.elements[qrHeader] !== undefined;
        
        const qrItem = document.createElement('div');
        qrItem.className = `layer-item qr-layer-item ${isQRVisible ? 'active' : ''}`;
        qrItem.dataset.header = qrHeader;
        
        if (state.activeHeader === qrHeader && isQRVisible) {
            qrItem.style.borderColor = 'var(--secondary)';
            qrItem.style.boxShadow = '0 0 8px var(--secondary-glow)';
        }
        
        qrItem.addEventListener('click', () => {
            if (isQRVisible) {
                selectField(qrHeader);
            }
        });
        
        const qrNameSpan = document.createElement('span');
        qrNameSpan.className = 'layer-item-name';
        const qrIconName = isQRVisible ? 'eye' : 'eye-off';
        qrNameSpan.innerHTML = `<i data-lucide="${qrIconName}" style="color: var(--secondary);"></i> <strong>[QR Code]</strong>`;
        qrItem.appendChild(qrNameSpan);
        
        const qrActionsDiv = document.createElement('div');
        qrActionsDiv.className = 'layer-actions';
        
        const qrToggleBtn = document.createElement('button');
        qrToggleBtn.className = 'layer-btn';
        qrToggleBtn.type = 'button';
        qrToggleBtn.style.color = isQRVisible ? 'var(--text-main)' : 'var(--text-muted)';
        qrToggleBtn.title = isQRVisible ? 'Hide QR Code' : 'Place QR Code on template';
        qrToggleBtn.innerHTML = `<i data-lucide="${isQRVisible ? 'eye-off' : 'eye'}"></i>`;
        
        qrToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (isQRVisible) {
                delete state.elements[qrHeader];
                if (state.activeHeader === qrHeader) {
                    const remaining = Object.keys(state.elements);
                    if (remaining.length > 0) {
                        selectField(remaining[0]);
                    } else {
                        state.activeHeader = null;
                        document.getElementById('field-selector').innerHTML = '';
                    }
                }
            } else {
                state.elements[qrHeader] = {
                    x: 80,
                    y: 80,
                    size: 150, // native px
                    contentTemplate: "Participant: {{Name}}\nActivity: Digital Literacy Seminar\nDate: May 27, 2026"
                };
                selectField(qrHeader);
            }
            populateDropdowns();
            renderLayerManager();
            updateWorkspaceOverlays();
        });
        
        qrActionsDiv.appendChild(qrToggleBtn);
        qrItem.appendChild(qrActionsDiv);
        listContainer.appendChild(qrItem);
    }
    
    lucide.createIcons({ node: listContainer });
}

function checkSetupState() {
    if (state.templateImage && state.csvData.length > 0) {
        document.getElementById('customization-panel').classList.remove('hidden');
        document.getElementById('export-panel').classList.remove('hidden');
        document.getElementById('preview-panel').classList.remove('hidden');
        
        // Populate layer visibility options
        renderLayerManager();
        
        // Select first active field by default
        const activeFields = Object.keys(state.elements);
        if (activeFields.length > 0) {
            selectField(activeFields[0]);
        } else {
            state.activeHeader = null;
        }
    }
}

// ==========================================
// 2. Workspace & Interactive Overlays
// ==========================================

function updateWorkspaceOverlays() {
    const container = document.getElementById('canvas-container');
    if (!container || !state.templateImage) return;
    
    // Remove existing overlays
    const overlays = container.querySelectorAll('.draggable-text, .draggable-qrcode');
    overlays.forEach(ov => ov.remove());
    
    const containerRect = container.getBoundingClientRect();
    const row = state.csvData[state.previewIndex] || {};
    
    // Scale factor: how much the preview image is scaled compared to native image
    const scale = containerRect.width / state.templateWidth;
    
    state.csvHeaders.forEach(header => {
        const config = state.elements[header];
        if (!config) return;
        
        const overlay = document.createElement('div');
        overlay.className = 'draggable-text';
        overlay.dataset.header = header;
        
        if (state.activeHeader === header) {
            overlay.classList.add('active');
        }
        
        // Use real column value for preview, fallback to placeholder
        const rawVal = row[header] !== undefined ? row[header] : `{{${header}}}`;
        const textVal = formatTextCase(rawVal, config.textCase || 'proper');
        overlay.innerHTML = `<span class="drag-badge">${header}</span><span class="overlay-text">${textVal}</span>`;
        
        // Sizing: scale native font size to screen viewport size
        const screenFontSize = Math.max(10, Math.round(config.fontSize * scale));
        
        // Styles
        overlay.style.left = `${config.x}%`;
        overlay.style.top = `${config.y}%`;
        overlay.style.fontFamily = config.fontFamily;
        overlay.style.fontSize = `${screenFontSize}px`;
        overlay.style.color = config.color;
        overlay.style.fontWeight = config.bold ? 'bold' : 'normal';
        overlay.style.fontStyle = config.italic ? 'italic' : 'normal';
        overlay.style.textAlign = config.align;
        
        // Alignment translate offsets
        if (config.align === 'center') {
            overlay.style.transform = 'translate(-50%, -50%)';
        } else if (config.align === 'left') {
            overlay.style.transform = 'translate(0, -50%)';
        } else if (config.align === 'right') {
            overlay.style.transform = 'translate(-100%, -50%)';
        }
        
        // Click selections
        overlay.addEventListener('click', (e) => {
            e.stopPropagation();
            selectField(header);
        });
        
        // Setup Drag & Drop
        makeElementDraggable(overlay, config);
        
        container.appendChild(overlay);
    });

    // Special QR Code Overlay
    if (state.elements['_qrcode']) {
        const config = state.elements['_qrcode'];
        const overlay = document.createElement('div');
        overlay.className = 'draggable-qrcode';
        overlay.dataset.header = '_qrcode';
        
        if (state.activeHeader === '_qrcode') {
            overlay.classList.add('active');
        }
        
        // Sizing: scale native QR size to screen viewport size
        const screenQRSize = Math.max(30, Math.round(config.size * scale));
        
        overlay.style.left = `${config.x}%`;
        overlay.style.top = `${config.y}%`;
        overlay.style.width = `${screenQRSize}px`;
        overlay.style.height = `${screenQRSize}px`;
        overlay.style.transform = 'translate(-50%, -50%)'; // Center pivot
        
        const badge = document.createElement('span');
        badge.className = 'drag-badge';
        badge.textContent = 'QR Code';
        overlay.appendChild(badge);
        
        // Interpolate content and generate QR base64
        const qrText = getQRContent(state.previewIndex);
        const img = document.createElement('img');
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.display = 'block';
        img.src = generateQRBase64(qrText, config.size);
        overlay.appendChild(img);
        
        // Click selection
        overlay.addEventListener('click', (e) => {
            e.stopPropagation();
            selectField('_qrcode');
        });
        
        // Drag handler
        makeElementDraggable(overlay, config);
        
        container.appendChild(overlay);
    }
}

function makeElementDraggable(overlay, config) {
    overlay.addEventListener('mousedown', dragStart);
    overlay.addEventListener('touchstart', dragStart, { passive: false });
    
    function dragStart(e) {
        if (e.type === 'touchstart') {
            // Stop page scroll on mobile
            e.preventDefault();
        }
        
        selectField(overlay.dataset.header);
        
        const container = document.getElementById('canvas-container');
        const rect = container.getBoundingClientRect();
        
        function dragMove(moveEvent) {
            let clientX, clientY;
            if (moveEvent.type === 'touchmove') {
                clientX = moveEvent.touches[0].clientX;
                clientY = moveEvent.touches[0].clientY;
            } else {
                clientX = moveEvent.clientX;
                clientY = moveEvent.clientY;
            }
            
            // Calculate coords relative to canvas container
            const x = clientX - rect.left;
            const y = clientY - rect.top;
            
            // Convert to percentage
            let pctX = (x / rect.width) * 100;
            let pctY = (y / rect.height) * 100;
            
            // Clamp 0 to 100
            pctX = Math.max(0, Math.min(100, pctX));
            pctY = Math.max(0, Math.min(100, pctY));
            
            // Save state
            config.x = pctX;
            config.y = pctY;
            
            // Update overlay position instantly
            overlay.style.left = `${pctX}%`;
            overlay.style.top = `${pctY}%`;
        }
        
        function dragEnd() {
            window.removeEventListener('mousemove', dragMove);
            window.removeEventListener('mouseup', dragEnd);
            window.removeEventListener('touchmove', dragMove);
            window.removeEventListener('touchend', dragEnd);
        }
        
        window.addEventListener('mousemove', dragMove);
        window.addEventListener('mouseup', dragEnd);
        window.addEventListener('touchmove', dragMove, { passive: false });
        window.addEventListener('touchend', dragEnd);
    }
}

// Selects active field and maps its configuration to control inputs
function selectField(header) {
    state.activeHeader = header;
    
    // Toggle active classes on screen overlays
    const overlays = document.querySelectorAll('.draggable-text, .draggable-qrcode');
    overlays.forEach(ov => {
        if (ov.dataset.header === header) {
            ov.classList.add('active');
        } else {
            ov.classList.remove('active');
        }
    });

    // Toggle active border on layer manager items
    const layerItems = document.querySelectorAll('.layer-item');
    layerItems.forEach(item => {
        if (item.dataset.header === header) {
            const colorVar = header === '_qrcode' ? 'var(--secondary)' : 'var(--primary)';
            const glowVar = header === '_qrcode' ? 'var(--secondary-glow)' : 'var(--primary-glow)';
            item.style.borderColor = colorVar;
            item.style.boxShadow = `0 0 8px ${glowVar}`;
        } else {
            item.style.borderColor = '';
            item.style.boxShadow = '';
        }
    });
    
    // Sync Select elements
    const selector = document.getElementById('field-selector');
    if (selector.value !== header) {
        selector.value = header;
    }
    
    const config = state.elements[header];
    if (!config) return;
    
    if (header === '_qrcode') {
        // Keep Font Options visible, show QR Options
        document.getElementById('font-options-block').classList.remove('hidden');
        document.getElementById('qr-options-block').classList.remove('hidden');
        
        // Sync QR fields
        document.getElementById('qr-size').value = config.size;
        document.getElementById('qr-size-val').textContent = `${config.size}px (Native)`;
        document.getElementById('qr-content-template').value = config.contentTemplate || '';
        
        // Show available placeholders
        const placeholdersList = state.csvHeaders.map(h => `{{${h}}}`).join(', ');
        document.getElementById('qr-placeholders-hint').textContent = `Available placeholders: ${placeholdersList}`;
    } else {
        // Show Font Options, Hide QR Options
        document.getElementById('font-options-block').classList.remove('hidden');
        document.getElementById('qr-options-block').classList.add('hidden');
        
        // Sync Font Family
        document.getElementById('font-family').value = config.fontFamily;
        
        // Sync Bold / Italic style badges
        document.getElementById('btn-bold').classList.toggle('active', config.bold);
        document.getElementById('btn-italic').classList.toggle('active', config.italic);
        
        // Sync Colors
        document.getElementById('text-color').value = config.color;
        document.getElementById('text-color-hex').value = config.color.toUpperCase();
        
        // Sync Size Slider
        document.getElementById('font-size').value = config.fontSize;
        document.getElementById('font-size-val').textContent = `${config.fontSize}px (Native)`;
        
        // Sync Alignments
        document.querySelectorAll('[data-align]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.align === config.align);
        });

        // Sync Text Case
        document.getElementById('text-case').value = config.textCase || 'proper';
    }
}

// ==========================================
// 3. Style & Customize Controls Setup
// ==========================================

function setupStylingHandlers() {
    // 3.1 Field Select Dropdown
    document.getElementById('field-selector').addEventListener('change', (e) => {
        selectField(e.target.value);
    });

    // 3.2 Font Family dropdown
    document.getElementById('font-family').addEventListener('change', (e) => {
        if (!state.activeHeader) return;
        state.elements[state.activeHeader].fontFamily = e.target.value;
        updateWorkspaceOverlays();
    });

    // 3.3 Bold Toggle
    document.getElementById('btn-bold').addEventListener('click', () => {
        if (!state.activeHeader) return;
        const target = state.elements[state.activeHeader];
        target.bold = !target.bold;
        document.getElementById('btn-bold').classList.toggle('active', target.bold);
        updateWorkspaceOverlays();
    });

    // 3.4 Italic Toggle
    document.getElementById('btn-italic').addEventListener('click', () => {
        if (!state.activeHeader) return;
        const target = state.elements[state.activeHeader];
        target.italic = !target.italic;
        document.getElementById('btn-italic').classList.toggle('active', target.italic);
        updateWorkspaceOverlays();
    });

    // 3.5 Text Color Picker
    document.getElementById('text-color').addEventListener('input', (e) => {
        if (!state.activeHeader) return;
        const color = e.target.value;
        state.elements[state.activeHeader].color = color;
        document.getElementById('text-color-hex').value = color.toUpperCase();
        updateWorkspaceOverlays();
    });

    // 3.6 Text Color Hex Input field
    document.getElementById('text-color-hex').addEventListener('input', (e) => {
        if (!state.activeHeader) return;
        let color = e.target.value.trim();
        if (color.startsWith('#') && color.length === 7) {
            state.elements[state.activeHeader].color = color;
            document.getElementById('text-color').value = color;
            updateWorkspaceOverlays();
        }
    });

    // 3.7 Font Size Slider
    document.getElementById('font-size').addEventListener('input', (e) => {
        if (!state.activeHeader) return;
        const val = parseInt(e.target.value);
        state.elements[state.activeHeader].fontSize = val;
        document.getElementById('font-size-val').textContent = `${val}px (Native)`;
        updateWorkspaceOverlays();
    });

    // 3.8 Alignment Toolbar Buttons
    document.querySelectorAll('[data-align]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!state.activeHeader) return;
            const alignment = btn.dataset.align;
            state.elements[state.activeHeader].align = alignment;
            
            // Toggle active visual classes
            document.querySelectorAll('[data-align]').forEach(b => {
                b.classList.toggle('active', b.dataset.align === alignment);
            });
            updateWorkspaceOverlays();
        });
    });

    // 3.9 Text Case Dropdown Selector
    document.getElementById('text-case').addEventListener('change', (e) => {
        if (!state.activeHeader) return;
        state.elements[state.activeHeader].textCase = e.target.value;
        updateWorkspaceOverlays();
    });

    // 3.10 QR Size Slider
    document.getElementById('qr-size').addEventListener('input', (e) => {
        if (state.activeHeader !== '_qrcode') return;
        const val = parseInt(e.target.value);
        state.elements['_qrcode'].size = val;
        document.getElementById('qr-size-val').textContent = `${val}px (Native)`;
        updateWorkspaceOverlays();
    });

    // 3.11 QR Content Template Textarea
    document.getElementById('qr-content-template').addEventListener('input', (e) => {
        if (state.activeHeader !== '_qrcode') return;
        state.elements['_qrcode'].contentTemplate = e.target.value;
        updateWorkspaceOverlays();
    });
}

// ==========================================
// 4. Navigation controls
// ==========================================

function setupNavigationHandlers() {
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const slider = document.getElementById('preview-slider');
    
    btnPrev.addEventListener('click', () => {
        if (state.previewIndex > 0) {
            state.previewIndex--;
            updatePreviewState();
        }
    });
    
    btnNext.addEventListener('click', () => {
        if (state.previewIndex < state.csvData.length - 1) {
            state.previewIndex++;
            updatePreviewState();
        }
    });
    
    slider.addEventListener('input', (e) => {
        state.previewIndex = parseInt(e.target.value);
        updatePreviewState();
    });
    
    // Window Resize Handler
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            updateWorkspaceOverlays();
        }, 120);
    });
}

function setupPreviewControls() {
    const slider = document.getElementById('preview-slider');
    slider.max = state.csvData.length - 1;
    slider.value = 0;
    slider.disabled = false;
    
    updatePreviewState();
}

function updatePreviewState() {
    const total = state.csvData.length;
    if (total === 0) return;
    
    // Update navigation buttons
    document.getElementById('btn-prev').disabled = state.previewIndex === 0;
    document.getElementById('btn-next').disabled = state.previewIndex === total - 1;
    
    // Update slider
    document.getElementById('preview-slider').value = state.previewIndex;
    
    // Update label text indicators
    document.getElementById('preview-counter').textContent = `Row ${state.previewIndex + 1} of ${total}`;
    
    const filenameCol = document.getElementById('filename-selector').value || state.csvHeaders[0];
    const record = state.csvData[state.previewIndex] || {};
    const labelVal = record[filenameCol] || '--';
    document.getElementById('preview-name-label').textContent = `Current: ${labelVal}`;
    
    // Update visual layouts
    updateWorkspaceOverlays();
}

// ==========================================
// 5. Native Canvas & Generation Logic
// ==========================================

function getOutputFormat() {
    const formatSelect = document.getElementById('format-selector').value;
    if (formatSelect === 'auto') {
        return state.templateIsPDF ? 'pdf' : 'png';
    }
    return formatSelect;
}

function cleanExportFilename(value, fallback = 'certificate') {
    const cleaned = String(value || '')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[. ]+$/g, '');

    return cleaned || fallback;
}

function convertCanvasToPDFBlob(canvas) {
    const { jsPDF } = window.jspdf;
    const orientation = canvas.width > canvas.height ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
        orientation: orientation,
        unit: 'px',
        format: [canvas.width, canvas.height]
    });
    
    // CRITICAL MEMORY OPTIMIZATION:
    // Use JPEG with 0.82 quality instead of uncompressed/lossless PNG.
    // Lossless PNG base64 strings consume massive memory for high-res canvases.
    // JPEG base64 strings are ~10x smaller, completely preventing Out of Memory crashes.
    const imgData = canvas.toDataURL('image/jpeg', 0.82);
    pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height, undefined, 'FAST');
    return pdf.output('blob');
}

function setupGenerationHandlers() {
    document.getElementById('btn-download-preview').addEventListener('click', downloadCurrentPreview);
    document.getElementById('btn-generate-zip').addEventListener('click', bulkGenerateZIP);
    
    document.getElementById('filename-selector').addEventListener('change', () => {
        updatePreviewState();
    });
}

/**
 * High-fidelity Canvas Render function
 * Renders a specific CSV record row onto a full-resolution offscreen canvas
 */
function renderRecordCanvas(index, asBlob = true) {
    return new Promise(async (resolve, reject) => {
        if (!state.templateImage || state.csvData.length === 0) {
            reject('No template or records loaded');
            return;
        }
        
        const canvas = document.getElementById('hidden-render-canvas');
        const ctx = canvas.getContext('2d');
        
        // Define canvas sizing (strictly matching high resolution native size)
        canvas.width = state.templateWidth;
        canvas.height = state.templateHeight;
        
        // 1. Draw Template Image
        ctx.drawImage(state.templateImage, 0, 0, state.templateWidth, state.templateHeight);
        
        const row = state.csvData[index];
        
        // Wait for all document fonts to load to prevent native Canvas rendering fallbacks
        try {
            await document.fonts.ready;
        } catch (err) {
            console.warn('Font loading API check timed out/failed. Proceeding standard render.', err);
        }
        
        // 2. Draw Text Overlays
        state.csvHeaders.forEach(header => {
            const config = state.elements[header];
            if (!config) return;
            
            const rawVal = row[header] !== undefined ? row[header] : '';
            const textVal = formatTextCase(rawVal, config.textCase || 'proper');
            
            // Build Context font string: "italic bold 48px 'Great Vibes', cursive"
            let stylePart = '';
            if (config.italic) stylePart += 'italic ';
            if (config.bold) stylePart += 'bold ';
            
            ctx.font = `${stylePart}${config.fontSize}px ${config.fontFamily}`;
            ctx.fillStyle = config.color;
            ctx.textAlign = config.align;
            ctx.textBaseline = 'middle'; // Center baseline aligns perfectly with DOM translate center
            
            // Calculate absolute position on the native dimensions
            const xPixel = (config.x / 100) * state.templateWidth;
            const yPixel = (config.y / 100) * state.templateHeight;
            
            // Render text
            ctx.fillText(textVal, xPixel, yPixel);
        });
        
        // 3. Draw QR Code if present
        if (state.elements['_qrcode']) {
            const config = state.elements['_qrcode'];
            const textVal = getQRContent(index);
            const size = config.size || 150;
            
            // Calculate absolute position on the native dimensions
            const xPixel = (config.x / 100) * state.templateWidth;
            const yPixel = (config.y / 100) * state.templateHeight;
            
            try {
                const qr = new QRious({
                    value: textVal || 'CertiGen Verification',
                    size: size,
                    level: 'H'
                });
                // Draw centered at xPixel, yPixel
                ctx.drawImage(qr.canvas, xPixel - size / 2, yPixel - size / 2, size, size);
            } catch (err) {
                console.error('Failed to draw QR code to canvas:', err);
            }
        }
        
        if (asBlob) {
            // Export to Blob
            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject('Canvas blob generation failed');
            }, 'image/png');
        } else {
            // Resolve directly (canvas already drawn on)
            resolve();
        }
    });
}

// Single preview download
async function downloadCurrentPreview() {
    if (!state.templateImage || state.csvData.length === 0) return;
    
    const btn = document.getElementById('btn-download-preview');
    const originalText = btn.innerHTML;
    
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin" style="width:16px;height:16px;"></i> Rendering...';
    lucide.createIcons({ node: btn });
    
    try {
        const targetFormat = getOutputFormat();
        const filenameCol = document.getElementById('filename-selector').value || state.csvHeaders[0];
        const record = state.csvData[state.previewIndex];
        const nameVal = (record[filenameCol] || `Record ${state.previewIndex + 1}`).trim();
        const safeName = cleanExportFilename(nameVal);
        
        // Render canvas
        const needPNG = (targetFormat !== 'pdf');
        const pngBlob = await renderRecordCanvas(state.previewIndex, needPNG);
        
        let downloadBlob = pngBlob;
        let extension = 'png';
        
        if (targetFormat === 'pdf') {
            const canvas = document.getElementById('hidden-render-canvas');
            downloadBlob = convertCanvasToPDFBlob(canvas);
            extension = 'pdf';
        }
        
        const url = URL.createObjectURL(downloadBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeName}.${extension}`;
        link.click();
        URL.revokeObjectURL(url);
        
        showToast(`Certificate preview downloaded as ${extension.toUpperCase()}!`, 'success');
    } catch (err) {
        console.error(err);
        showToast('Download generation failed.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
        lucide.createIcons({ node: btn });
    }
}

// Bulk generation ZIP compiler
async function bulkGenerateZIP() {
    if (!state.templateImage || state.csvData.length === 0) return;
    
    const btn = document.getElementById('btn-generate-zip');
    const progressPanel = document.getElementById('progress-panel');
    const progressFill = document.getElementById('progress-bar-fill');
    const progressPercent = document.getElementById('progress-percent');
    const progressTitle = document.getElementById('progress-title');
    const progressSubtext = document.getElementById('progress-subtext');
    
    btn.disabled = true;
    progressPanel.style.display = 'block';
    
    const zip = new JSZip();
    const total = state.csvData.length;
    const filenameCol = document.getElementById('filename-selector').value || state.csvHeaders[0];
    const targetFormat = getOutputFormat();
    
    // Hash to track duplicates
    const nameCounts = {};
    
    try {
        for (let i = 0; i < total; i++) {
            const row = state.csvData[i];
            const nameVal = String(row[filenameCol] || `Record ${i + 1}`).trim();
            
            // Progress Bar update
            const progress = Math.round((i / total) * 100);
            progressFill.style.width = `${progress}%`;
            progressPercent.textContent = `${progress}%`;
            progressTitle.textContent = `Generating Certificates (${i + 1}/${total})`;
            progressSubtext.textContent = `Drawing: ${nameVal}`;
            
            let safeName = cleanExportFilename(nameVal, `Record ${i + 1}`);
            
            // Handle name collision
            if (nameCounts[safeName] !== undefined) {
                nameCounts[safeName]++;
                safeName = `${safeName} (${nameCounts[safeName] + 1})`;
            } else {
                nameCounts[safeName] = 0;
            }
            
            // High fidelity render to canvas (only generate PNG Blob if exporting as PNG)
            const needPNG = (targetFormat !== 'pdf');
            const pngBlob = await renderRecordCanvas(i, needPNG);
            
            let outputBlob = pngBlob;
            let extension = 'png';
            
            if (targetFormat === 'pdf') {
                const canvas = document.getElementById('hidden-render-canvas');
                outputBlob = convertCanvasToPDFBlob(canvas);
                extension = 'pdf';
            }
            
            zip.file(`${safeName}.${extension}`, outputBlob);
            
            // Explicitly dereference massive objects to prompt immediate JS garbage collection
            outputBlob = null;
            
            // Yield UI thread to prevent tab crash/freeze & let browser garbage collect
            await new Promise(resolve => setTimeout(resolve, 15));
        }
        
        // ZIP Assembly
        progressTitle.textContent = 'Compiling ZIP File...';
        progressSubtext.textContent = 'Compressing files, please wait...';
        progressFill.style.width = '100%';
        progressPercent.textContent = '99%';
        
        const zipBlob = await zip.generateAsync({ type: 'blob' }, (metadata) => {
            if (metadata.percent) {
                progressPercent.textContent = `${Math.round(metadata.percent)}%`;
            }
        });
        
        // Trigger save
        const url = URL.createObjectURL(zipBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `certificates_${targetFormat}_bundle.zip`;
        link.click();
        URL.revokeObjectURL(url);
        
        showToast(`Successfully packaged ${total} certificates in ${targetFormat.toUpperCase()}!`, 'success');
    } catch (err) {
        console.error(err);
        showToast('Generation processing failed', 'error');
    } finally {
        btn.disabled = false;
        progressPanel.style.display = 'none';
    }
}

// ==========================================
// 6. Existing Certificate Rename Organizer
// ==========================================

function setupOrganizerHandlers() {
    const folderInput = document.getElementById('organizer-folder-input');
    const folderDropzone = document.getElementById('organizer-folder-dropzone');
    const csvInput = document.getElementById('organizer-csv-input');
    const csvDropzone = document.getElementById('organizer-csv-dropzone');
    const columnSelect = document.getElementById('organizer-name-column');
    const downloadBtn = document.getElementById('btn-download-organized-zip');

    if (!folderInput || !folderDropzone || !csvInput || !csvDropzone || !columnSelect || !downloadBtn) return;

    folderDropzone.addEventListener('click', () => folderInput.click());
    folderDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        folderDropzone.classList.add('dragover');
    });
    folderDropzone.addEventListener('dragleave', () => folderDropzone.classList.remove('dragover'));
    folderDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        folderDropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) handleOrganizerFolder(e.dataTransfer.files);
    });
    folderInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleOrganizerFolder(e.target.files);
    });

    csvDropzone.addEventListener('click', () => csvInput.click());
    csvDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        csvDropzone.classList.add('dragover');
    });
    csvDropzone.addEventListener('dragleave', () => csvDropzone.classList.remove('dragover'));
    csvDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        csvDropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) parseOrganizerCSV(e.dataTransfer.files[0]);
    });
    csvInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) parseOrganizerCSV(e.target.files[0]);
    });

    columnSelect.addEventListener('change', renderOrganizerPreview);
    downloadBtn.addEventListener('click', downloadOrganizedCertificatesZIP);
}

function handleOrganizerFolder(fileList) {
    const certificateExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg']);
    const files = Array.from(fileList)
        .filter(file => certificateExtensions.has(getFileExtension(file.name).toLowerCase()))
        .sort((a, b) => {
            const aPath = a.webkitRelativePath || a.name;
            const bPath = b.webkitRelativePath || b.name;
            return aPath.localeCompare(bPath, undefined, { numeric: true, sensitivity: 'base' });
        });

    if (files.length === 0) {
        showToast('No supported certificate files found in that folder.', 'error');
        return;
    }

    state.organizerFiles = files;
    document.getElementById('organizer-folder-filename').textContent = `${files.length} certificate file${files.length === 1 ? '' : 's'} selected`;
    document.getElementById('organizer-folder-badge').classList.remove('hidden');
    renderOrganizerPreview();
    showToast(`Loaded ${files.length} certificate file${files.length === 1 ? '' : 's'} for renaming.`, 'success');
}

function parseOrganizerCSV(file) {
    if (!file.name.toLowerCase().endsWith('.csv')) {
        showToast('Please upload a valid CSV name list.', 'error');
        return;
    }

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            if (results.errors.length > 0) {
                showToast('Error parsing organizer CSV.', 'error');
                return;
            }
            if (results.data.length === 0) {
                showToast('Organizer CSV is empty.', 'error');
                return;
            }

            state.organizerRows = results.data;
            state.organizerHeaders = Object.keys(results.data[0] || {});
            populateOrganizerColumnSelect();

            document.getElementById('organizer-csv-filename').textContent = file.name;
            document.getElementById('organizer-csv-badge').classList.remove('hidden');
            renderOrganizerPreview();
            showToast(`Loaded ${state.organizerRows.length} rename row${state.organizerRows.length === 1 ? '' : 's'}.`, 'success');
        }
    });
}

function populateOrganizerColumnSelect() {
    const select = document.getElementById('organizer-name-column');
    if (!select) return;

    select.innerHTML = '';
    if (state.organizerHeaders.length === 0) {
        select.innerHTML = '<option value="">Upload CSV first</option>';
        return;
    }

    state.organizerHeaders.forEach(header => {
        const option = document.createElement('option');
        option.value = header;
        option.textContent = header;
        select.appendChild(option);
    });

    const preferredHeader = state.organizerHeaders.find(header => {
        const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, '');
        return normalized.includes('filename') ||
            normalized.includes('certificatename') ||
            normalized.includes('fullname') ||
            normalized.includes('name');
    });

    select.value = preferredHeader || state.organizerHeaders[0];
}

function getFileExtension(filename) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    const dotIndex = cleanName.lastIndexOf('.');
    return dotIndex > 0 ? cleanName.slice(dotIndex + 1) : '';
}

function getBaseName(filename) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    const dotIndex = cleanName.lastIndexOf('.');
    return dotIndex > 0 ? cleanName.slice(0, dotIndex) : cleanName;
}

function sanitizeOrganizerFilename(name, fallback) {
    const cleaned = String(name || '')
        .trim()
        .replace(/[\x00-\x1f<>:"/\\|?*]/g, '-')
        .replace(/[. ]+$/g, '');

    return cleaned || fallback;
}

function escapeOrganizerText(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildOrganizerFilename(rawName, originalFilename, index) {
    const originalExt = getFileExtension(originalFilename);
    const raw = String(rawName || '').trim();
    const fallback = `certificate-${index + 1}`;
    const rawExt = getFileExtension(raw);

    if (rawExt) {
        return sanitizeOrganizerFilename(raw, `${fallback}.${originalExt || rawExt}`);
    }

    const safeBase = sanitizeOrganizerFilename(raw, fallback);
    return originalExt ? `${safeBase}.${originalExt}` : safeBase;
}

function dedupeOrganizerFilename(filename, usedNames) {
    if (!usedNames.has(filename)) {
        usedNames.add(filename);
        return { filename, adjusted: false };
    }

    const ext = getFileExtension(filename);
    const base = getBaseName(filename);
    let counter = 2;
    let nextName = ext ? `${base} (${counter}).${ext}` : `${base} (${counter})`;

    while (usedNames.has(nextName)) {
        counter++;
        nextName = ext ? `${base} (${counter}).${ext}` : `${base} (${counter})`;
    }

    usedNames.add(nextName);
    return { filename: nextName, adjusted: true };
}

function buildOrganizerRenamePlan() {
    const select = document.getElementById('organizer-name-column');
    const column = select ? select.value : state.organizerHeaders[0];
    const usedNames = new Set();

    return state.organizerFiles.map((file, index) => {
        const row = state.organizerRows[index];
        const rawName = row && column ? row[column] : '';
        const hasCsvName = String(rawName || '').trim().length > 0;
        const initialName = buildOrganizerFilename(rawName, file.name, index);
        const deduped = dedupeOrganizerFilename(initialName, usedNames);

        return {
            file,
            row,
            originalName: file.webkitRelativePath || file.name,
            newName: deduped.filename,
            hasCsvName,
            adjusted: deduped.adjusted
        };
    });
}

function renderOrganizerPreview() {
    const tbody = document.getElementById('organizer-preview-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (state.organizerFiles.length === 0 || state.organizerRows.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="2" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">
                    Upload a certificate folder and CSV list to preview renamed files.
                </td>
            </tr>
        `;
        return;
    }

    const plan = buildOrganizerRenamePlan();
    const previewRows = plan.slice(0, 8);

    previewRows.forEach(item => {
        const row = document.createElement('tr');
        const note = !item.hasCsvName
            ? '<div style="color: var(--warning); font-size: 0.75rem;">Missing CSV name; fallback used</div>'
            : item.adjusted
                ? '<div style="color: var(--warning); font-size: 0.75rem;">Duplicate adjusted</div>'
                : '';

        row.innerHTML = `
            <td>${escapeOrganizerText(item.originalName)}</td>
            <td><strong>${escapeOrganizerText(item.newName)}</strong>${note}</td>
        `;
        tbody.appendChild(row);
    });

    if (plan.length > previewRows.length) {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td colspan="2" style="text-align: center; color: var(--text-muted); padding: 0.75rem;">
                ${plan.length - previewRows.length} more file${plan.length - previewRows.length === 1 ? '' : 's'} will be included in the ZIP.
            </td>
        `;
        tbody.appendChild(row);
    }

    if (state.organizerFiles.length !== state.organizerRows.length) {
        const row = document.createElement('tr');
        const diffText = state.organizerFiles.length > state.organizerRows.length
            ? `${state.organizerFiles.length - state.organizerRows.length} extra file${state.organizerFiles.length - state.organizerRows.length === 1 ? '' : 's'} will use fallback names.`
            : `${state.organizerRows.length - state.organizerFiles.length} extra CSV row${state.organizerRows.length - state.organizerFiles.length === 1 ? '' : 's'} will not be used.`;
        row.innerHTML = `
            <td colspan="2" style="text-align: center; color: var(--warning); padding: 0.75rem;">
                ${diffText}
            </td>
        `;
        tbody.appendChild(row);
    }
}

async function downloadOrganizedCertificatesZIP() {
    if (state.organizerFiles.length === 0) {
        showToast('Upload a certificate folder first.', 'error');
        return;
    }
    if (state.organizerRows.length === 0) {
        showToast('Upload a CSV name list first.', 'error');
        return;
    }
    if (typeof JSZip === 'undefined') {
        showToast('ZIP engine is not loaded yet. Try again in a moment.', 'error');
        return;
    }

    const btn = document.getElementById('btn-download-organized-zip');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Organizing...';
    lucide.createIcons({ node: btn });

    try {
        const zip = new JSZip();
        const plan = buildOrganizerRenamePlan();

        plan.forEach(item => {
            zip.file(item.newName, item.file);
        });

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(zipBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'organized_certificates.zip';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        const adjustedCount = plan.filter(item => item.adjusted).length;
        const message = adjustedCount > 0
            ? `Organized ${plan.length} files. ${adjustedCount} duplicate name${adjustedCount === 1 ? '' : 's'} adjusted.`
            : `Organized ${plan.length} renamed certificate file${plan.length === 1 ? '' : 's'}.`;
        showToast(message, 'success');
    } catch (error) {
        console.error(error);
        showToast('Failed to organize certificate files.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
        lucide.createIcons({ node: btn });
    }
}

// ==========================================
// 6. Utility Functions
// ==========================================

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const iconName = type === 'success' ? 'check-circle' : 'alert-circle';
    toast.innerHTML = `
        <i data-lucide="${iconName}"></i>
        <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Render icon in toast
    lucide.createIcons({ node: toast });
    
    // Animate removal
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse';
        setTimeout(() => toast.remove(), 280);
    }, 3800);
}

// ==========================================
// 7. Data Cleaner Step 1 Logic
// ==========================================

function setupCleanerHandlers() {
    // Attendance dropzone triggers
    const attInput = document.getElementById('clean-attendance-input');
    const attDrop = document.getElementById('clean-attendance-dropzone');
    attDrop.addEventListener('click', () => attInput.click());
    attDrop.addEventListener('dragover', (e) => { e.preventDefault(); attDrop.classList.add('dragover'); });
    attDrop.addEventListener('dragleave', () => attDrop.classList.remove('dragover'));
    attDrop.addEventListener('drop', (e) => {
        e.preventDefault();
        attDrop.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) parseAttendanceCSV(e.dataTransfer.files[0]);
    });
    attInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) parseAttendanceCSV(e.target.files[0]);
    });

    // Evaluation dropzone triggers
    const evalInput = document.getElementById('clean-evaluation-input');
    const evalDrop = document.getElementById('clean-evaluation-dropzone');
    evalDrop.addEventListener('click', () => evalInput.click());
    evalDrop.addEventListener('dragover', (e) => { e.preventDefault(); evalDrop.classList.add('dragover'); });
    evalDrop.addEventListener('dragleave', () => evalDrop.classList.remove('dragover'));
    evalDrop.addEventListener('drop', (e) => {
        e.preventDefault();
        evalDrop.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) parseEvaluationCSV(e.dataTransfer.files[0]);
    });
    evalInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) parseEvaluationCSV(e.target.files[0]);
    });



    // Button event clickers
    document.getElementById('btn-load-clean-demo').addEventListener('click', loadCleanerDemoData);
    document.getElementById('btn-download-cleaned-csv').addEventListener('click', downloadCleanedCSV);
    document.getElementById('btn-download-required-data').addEventListener('click', downloadRequiredDataCSV);
    document.getElementById('btn-download-foot-traffic').addEventListener('click', downloadFootTrafficCSV);
    document.getElementById('btn-proceed-to-designer').addEventListener('click', () => switchStep(2));
    document.getElementById('btn-download-preview-list').addEventListener('click', downloadPreviewListCSV);
    
    // Direct step clicks
    document.getElementById('step-node-1').addEventListener('click', () => switchStep(1));
    document.getElementById('step-node-2').addEventListener('click', () => {
        if (state.cleanedParticipants.length > 0) {
            switchStep(2);
        } else {
            showToast('Please clean and integrate CSV data in Step 1 first.', 'error');
        }
    });

    // Preview tab switchers
    const tabUnique = document.getElementById('tab-btn-unique');
    const tabCompleted = document.getElementById('tab-btn-completed');
    
    tabUnique.addEventListener('click', () => {
        tabUnique.classList.add('active');
        tabCompleted.classList.remove('active');
        state.previewActiveTab = 'unique';
        renderCleanerPreviewTable();
    });
    
    tabCompleted.addEventListener('click', () => {
        tabCompleted.classList.add('active');
        tabUnique.classList.remove('active');
        state.previewActiveTab = 'completed';
        renderCleanerPreviewTable();
    });
}

function parseAttendanceCSV(file) {
    if (!file.name.endsWith('.csv')) {
        showToast('Please upload a valid CSV file', 'error');
        return;
    }
    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            if (results.errors.length > 0) {
                showToast('Error parsing attendance CSV', 'error');
                return;
            }
            state.attendanceData = results.data;
            document.getElementById('clean-attendance-filename').textContent = file.name;
            document.getElementById('clean-attendance-badge').classList.remove('hidden');
            showToast('Attendance form loaded successfully', 'success');
            processDataCleaning();
        }
    });
}

function parseEvaluationCSV(file) {
    if (!file.name.endsWith('.csv')) {
        showToast('Please upload a valid CSV file', 'error');
        return;
    }
    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            if (results.errors.length > 0) {
                showToast('Error parsing evaluation CSV', 'error');
                return;
            }
            state.evaluationData = results.data;
            document.getElementById('clean-evaluation-filename').textContent = file.name;
            document.getElementById('clean-evaluation-badge').classList.remove('hidden');
            showToast('Evaluation form loaded successfully', 'success');
            processDataCleaning();
        }
    });
}

// Define sector configuration
const SECTOR_CONFIG = [
    { 
        name: "Student", 
        matches: ["student", "students", "scholar"] 
    },
    { 
        name: "Gov't Workforce", 
        matches: [
            "government", "gov't", "govt", "gov", "government workforce",
            "teacher", "educator", "instructor", "professor",
            "nurse", "doctor", "health worker",
            "police", "firefighter", "public servant",
            "national government", "ng", "local government", "lg", "lg unit",
            "state university", "suc", "local college", "luc",
            "deped", "ched", "tesda", "dswd", "doe", "dpwh", "denr", "philippine government"
        ] 
    },
    { 
        name: "PWD", 
        matches: ["pwd", "person with disability", "disability", "disabled"] 
    },
    { 
        name: "LGBTQ", 
        matches: ["lgbt", "lgbtq", "lgbtqia", "lesbian", "gay", "bisexual", "transgender", "queer", "sogie"] 
    },
    { 
        name: "Sr. Citizens", 
        matches: ["senior", "senior citizen", "elderly", "sr", "sr citizen"] 
    },
    { 
        name: "OSY", 
        matches: ["osy", "out of school youth", "out-of-school"] 
    },
    { 
        name: "Indigent", 
        matches: ["indigent", "poor", "low income", "4ps", "pantawid"] 
    },
    { 
        name: "Others", 
        matches: ["other", "others", "none of the above", "none"] 
    }
];

// Function to determine which sectors a participant belongs to
function getParticipantSectors(participant) {
    const rawData = participant.rawData || {};
    let sectorValue = '';
    
    // Get sector value from raw data
    for (const key in rawData) {
        const trimmedKey = key.trim();
        if (trimmedKey.includes('Please select one from the following group affiliation') ||
            trimmedKey.toLowerCase().includes('sector')) {
            sectorValue = rawData[key];
            break;
        }
    }
    if (!sectorValue) {
        sectorValue = rawData.Sectors || rawData.Sector || '';
    }
    
    const matchedSectors = new Set();
    const normalizedValue = sectorValue.toLowerCase();
    
    // Check each sector's match rules
    for (const sector of SECTOR_CONFIG) {
        for (const match of sector.matches) {
            if (normalizedValue.includes(match)) {
                matchedSectors.add(sector.name);
                break;
            }
        }
    }
    
    // If no sectors matched, default to "Others"
    if (matchedSectors.size === 0) {
        matchedSectors.add("Others");
    }
    
    return matchedSectors;
}

function renderFootTrafficTable() {
    const tbody = document.getElementById('foot-traffic-table-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (state.cleanedParticipants.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="17" style="text-align: center; color: var(--text-muted); padding: 2rem;">
                    Upload attendance and evaluation CSV files to preview foot traffic data.
                </td>
            </tr>
        `;
        return;
    }
    
    state.cleanedParticipants.forEach((participant, index) => {
        const rawData = participant.rawData || {};
        const row = document.createElement('tr');
        const participantSectors = getParticipantSectors(participant);
        
        // Build sector checkmarks
        let sectorCells = '';
        for (const sector of SECTOR_CONFIG) {
            const hasCheck = participantSectors.has(sector.name);
            sectorCells += `<td style="text-align: center;">${hasCheck ? '<i data-lucide="check-circle" style="color: #10b981; width: 20px; height: 20px;"></i>' : ''}</td>`;
        }
        
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${participant.Name || rawData.Name || rawData['Full Name'] || ''}</td>
            <td>${participant.Sex || rawData.Sex || rawData['Sex/Gender'] || ''}</td>
            <td>${rawData.Age || ''}</td>
            <td>${rawData['City/Municipality'] || rawData.City || rawData.Municipality || ''}</td>
            <td>${rawData.Barangay || ''}</td>
            <td>${rawData.Center || rawData['Center (Name of DICT-owned and Partner-owned DTC)'] || ''}</td>
            ${sectorCells}
            <td>${rawData['Service Availed'] || rawData.Service || ''}</td>
            <td>${rawData.Date || ''}</td>
        `;
        
        tbody.appendChild(row);
    });
    
    // Render Lucide icons
    lucide.createIcons({ node: tbody });
}

function downloadFootTrafficCSV() {
    if (state.cleanedParticipants.length === 0) return;
    
    let csvContent = "\uFEFF"; // UTF-8 BOM for Excel
    // Build CSV header
    csvContent += "ID,Name,Sex,Age,City/Municipality,Barangay,Center,Student,Gov't Workforce,PWD,LGBTQ,Sr. Citizens,OSY,Indigent,Others,Service Availed,Date\n";
    
    state.cleanedParticipants.forEach((participant, index) => {
        const rawData = participant.rawData || {};
        const participantSectors = getParticipantSectors(participant);
        
        // Escape CSV fields
        const escapeCSV = (field) => {
            if (field === undefined || field === null) return '';
            const str = String(field);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };
        
        // Build sector values (✓ or empty)
        let sectorValues = '';
        for (const sector of SECTOR_CONFIG) {
            const hasCheck = participantSectors.has(sector.name);
            sectorValues += `${hasCheck ? '✓' : ''},`;
        }
        
        // Build full CSV row
        csvContent += `${index + 1},` +
            `${escapeCSV(participant.Name || rawData.Name || rawData['Full Name'] || '')},` +
            `${escapeCSV(participant.Sex || rawData.Sex || rawData['Sex/Gender'] || '')},` +
            `${escapeCSV(rawData.Age || '')},` +
            `${escapeCSV(rawData['City/Municipality'] || rawData.City || rawData.Municipality || '')},` +
            `${escapeCSV(rawData.Barangay || '')},` +
            `${escapeCSV(rawData.Center || rawData['Center (Name of DICT-owned and Partner-owned DTC)'] || '')},` +
            `${sectorValues}` +
            `${escapeCSV(rawData['Service Availed'] || rawData.Service || '')},` +
            `${escapeCSV(rawData.Date || '')}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "foot_traffic_data.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast('Foot traffic CSV downloaded successfully!', 'success');
}

function processDataCleaning() {
    if (state.attendanceData.length === 0 && state.evaluationData.length === 0) return;
    
    state.duplicatesLog = [];
    
    function capitalizeWord(word) {
        if (!word) return '';
        return word.trim()
            .replace(/\s+/g, ' ')
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');
    }
    
    function formatNameLastFirst(row, nameKey, lastNameKey, firstNameKey, middleNameKey) {
        // Helper to format middle initial - always return initial
        function formatMiddle(mid) {
            if (!mid) return '';
            const m = capitalizeWord(mid).trim();
            if (!m) return '';
            // Take first character and add period
            return m.charAt(0).toUpperCase() + '.';
        }

        // Case 1: Separate columns found (Last, First, Middle)
        if (lastNameKey && firstNameKey) {
            const last = capitalizeWord(row[lastNameKey]);
            const first = capitalizeWord(row[firstNameKey]);
            const middle = middleNameKey ? formatMiddle(row[middleNameKey]) : '';
            
            let firstMiddle = [first, middle].filter(Boolean).join(' ');
            let parts = [];
            if (last) parts.push(last);
            if (firstMiddle) parts.push(firstMiddle);
            
            return parts.join(', ');
        }
        
        // Case 2: Only single name column found
        if (nameKey) {
            let fullName = String(row[nameKey] || '').trim().replace(/\s+/g, ' ');
            if (!fullName) return '';
            
            // If already contains a comma, assume "Last, First" format (keep ALL after comma as first name)
            if (fullName.includes(',')) {
                const commaParts = fullName.split(',');
                const last = capitalizeWord(commaParts[0]);
                const rest = commaParts.slice(1).join(' ').trim().replace(/\s+/g, ' ');
                const cleanFirst = capitalizeWord(rest);
                return `${last}, ${cleanFirst}`;
            }
            
            const parts = fullName.split(' ');
            if (parts.length === 1) {
                return capitalizeWord(parts[0]);
            }
            
            const compoundPrefixes = ['de', 'del', 'la', 'los', 'san', 'sta', 'sta.'];
            let lastNameParts = [];
            
            const lastWord = parts[parts.length - 1];
            const prevWord = parts[parts.length - 2] ? parts[parts.length - 2].toLowerCase() : '';
            const prevPrevWord = parts[parts.length - 3] ? parts[parts.length - 3].toLowerCase() : '';
            
            if (prevWord === 'la' && prevPrevWord === 'de') {
                lastNameParts = parts.slice(parts.length - 3);
                parts.splice(parts.length - 3, 3);
            } else if (compoundPrefixes.includes(prevWord)) {
                lastNameParts = parts.slice(parts.length - 2);
                parts.splice(parts.length - 2, 2);
            } else {
                lastNameParts = [parts[parts.length - 1]];
                parts.splice(parts.length - 1, 1);
            }
            
            const lastName = lastNameParts.join(' ');
            
            let firstName = '';
            let middleName = '';
            
            if (parts.length > 1) {
                middleName = parts[parts.length - 1];
                parts.splice(parts.length - 1, 1);
            }
            
            firstName = parts.join(' ');
            
            const cleanLast = capitalizeWord(lastName);
            const cleanFirst = capitalizeWord(firstName);
            const cleanMiddle = formatMiddle(middleName);
            
            let firstMiddle = [cleanFirst, cleanMiddle].filter(Boolean).join(' ');
            let nameParts = [];
            if (cleanLast) nameParts.push(cleanLast);
            if (firstMiddle) nameParts.push(firstMiddle);
            
            return nameParts.join(', ');
        }
        
        return '';
    }
    
    function cleanEmail(email) {
        if (!email) return '';
        return email.trim().toLowerCase();
    }

    function cleanPhone(phone) {
        if (!phone) return '';
        // Remove all non-digit characters
        return phone.trim().replace(/\D/g, '');
    }
    
    function findColumns(row) {
        const keys = Object.keys(row);
        
        // Normalize keys by converting to lowercase and removing non-alphanumeric characters
        const normalize = (str) => str.toLowerCase().replace(/[^a-z0-9]/g, '');
        
        const lastNameKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('lastname') || 
                   normalized.includes('familyname') || 
                   normalized.includes('surname') || 
                   normalized.includes('apelyido') ||
                   normalized === 'last' ||
                   normalized === 'family';
        });
        
        const firstNameKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('firstname') || 
                   normalized.includes('givenname') || 
                   normalized.includes('pangalan') ||
                   normalized === 'first' ||
                   normalized === 'given';
        });
        
        const middleNameKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('middlename') || 
                   normalized.includes('middleinitial') || 
                   normalized.includes('middleinitials') ||
                   normalized === 'middle' ||
                   normalized === 'mi';
        });
        
        const nameKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('fullname') || 
                   normalized.includes('fullname') || 
                   normalized.includes('participantname') || 
                   normalized.includes('name') || 
                   normalized.includes('participant');
        });
        
        const emailKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('email') || 
                   normalized.includes('gmail') ||
                   normalized.includes('emailaddress');
        });
        
        const phoneKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized.includes('phone') || 
                   normalized.includes('mobile') ||
                   normalized.includes('cell') ||
                   normalized.includes('contact') ||
                   normalized.includes('cp') ||
                   normalized === 'tel';
        });
        
        const sexKey = keys.find(k => {
            const normalized = normalize(k);
            return normalized === 'sex' || 
                   normalized === 'gender' || 
                   normalized.includes('gender') || 
                   normalized.includes('sex');
        });
        
        return { nameKey, emailKey, sexKey, lastNameKey, firstNameKey, middleNameKey, phoneKey };
    }
    
    const uniqueMap = {};
    const auditRecords = [];

    // Helper to check if two records are duplicates
    function isDuplicate(record1, record2) {
        // Check exact email match
        if (record1.Email && record2.Email && record1.Email === record2.Email) return true;
        // Check exact phone match
        if (record1.Phone && record2.Phone && record1.Phone === record2.Phone) return true;
        // Check exact name match
        if (record1.Name && record2.Name && record1.Name.toLowerCase() === record2.Name.toLowerCase()) return true;
        return false;
    }

    function normalizeNameForAudit(name) {
        return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function sourceSummary(records) {
        return [...new Set(records.map(r => r.Source))].join(' and ');
    }

    function isNormalCrossFormMatch(records) {
        if (records.length !== 2) return false;
        const sources = new Set(records.map(r => r.Source));
        const names = new Set(records.map(r => normalizeNameForAudit(r.Name)).filter(Boolean));
        const emails = new Set(records.map(r => r.Email).filter(Boolean));
        const phones = new Set(records.map(r => r.Phone).filter(Boolean));

        return sources.has('Attendance') &&
            sources.has('Evaluation') &&
            sources.size === 2 &&
            names.size <= 1 &&
            emails.size <= 1 &&
            phones.size <= 1;
    }

    function buildDuplicateLogs(records) {
        const logs = [];

        function groupByValue(field) {
            return records.reduce((acc, record) => {
                const value = record[field];
                if (!value) return acc;
                if (!acc[value]) acc[value] = [];
                acc[value].push(record);
                return acc;
            }, {});
        }

        function pushLog(log) {
            logs.push({ id: `${log.type}:${log.value}:${logs.length}`, ...log });
        }

        Object.entries(groupByValue('Email')).forEach(([email, matches]) => {
            if (matches.length < 2 || isNormalCrossFormMatch(matches)) return;
            pushLog({
                type: 'Duplicate Email',
                name: [...new Set(matches.map(r => r.Name).filter(Boolean))].join(' / '),
                email,
                phone: '',
                value: email,
                count: matches.length,
                source: sourceSummary(matches),
                detail: `${matches.length} records use this email`
            });
        });

        Object.entries(groupByValue('Phone')).forEach(([phone, matches]) => {
            if (matches.length < 2 || isNormalCrossFormMatch(matches)) return;
            pushLog({
                type: 'Duplicate Mobile',
                name: [...new Set(matches.map(r => r.Name).filter(Boolean))].join(' / '),
                email: '',
                phone,
                value: phone,
                count: matches.length,
                source: sourceSummary(matches),
                detail: `${matches.length} records use this mobile number`
            });
        });

        const byName = records.reduce((acc, record) => {
            const key = normalizeNameForAudit(record.Name);
            if (!key) return acc;
            if (!acc[key]) acc[key] = [];
            acc[key].push(record);
            return acc;
        }, {});

        Object.values(byName).forEach(matches => {
            if (matches.length < 2 || isNormalCrossFormMatch(matches)) return;
            const emails = [...new Set(matches.map(r => r.Email).filter(Boolean))];
            const phones = [...new Set(matches.map(r => r.Phone).filter(Boolean))];
            if (emails.length <= 1 && phones.length <= 1) return;

            pushLog({
                type: 'Duplicate Name',
                name: matches[0].Name,
                email: emails.join(' / '),
                phone: phones.join(' / '),
                value: matches[0].Name,
                count: matches.length,
                source: sourceSummary(matches),
                detail: [
                    emails.length > 1 ? 'different emails' : '',
                    phones.length > 1 ? 'different mobile numbers' : ''
                ].filter(Boolean).join(', ')
            });
        });

        return logs.sort((a, b) => a.type.localeCompare(b.type) || a.value.localeCompare(b.value));
    }
    
    function extractRecords(dataArray, sourceName) {
        dataArray.forEach(row => {
            const { nameKey, emailKey, sexKey, lastNameKey, firstNameKey, middleNameKey, phoneKey } = findColumns(row);
            const rawEmail = emailKey ? row[emailKey] : '';
            const rawSex = sexKey ? row[sexKey] : '';
            const rawPhone = phoneKey ? row[phoneKey] : '';
            
            const cName = formatNameLastFirst(row, nameKey, lastNameKey, firstNameKey, middleNameKey);
            const cEmail = cleanEmail(rawEmail);
            const cPhone = cleanPhone(rawPhone);
            let cSex = rawSex.trim().toLowerCase();
            if (cSex.startsWith('m')) cSex = 'Male';
            else if (cSex.startsWith('f')) cSex = 'Female';
            else cSex = '';
            
            if (!cName) return;

            // Create a temporary record to check duplicates
            const tempRecord = {
                Name: cName,
                Email: cEmail,
                Phone: cPhone,
                Sex: cSex,
                Source: sourceName,
                rawData: { ...row }
            };

            auditRecords.push(tempRecord);

            // Check if this record matches any existing in uniqueMap
            let foundDuplicate = false;
            for (const existingKey in uniqueMap) {
                if (isDuplicate(tempRecord, uniqueMap[existingKey])) {
                    foundDuplicate = true;
                    const existing = uniqueMap[existingKey];
                    
                    // Merge data
                    if (!existing.Sex && cSex) existing.Sex = cSex;
                    if (!existing.Email && cEmail) existing.Email = cEmail;
                    if (!existing.Phone && cPhone) existing.Phone = cPhone;
                    existing.rawData = { ...existing.rawData, ...row };
                    if (sourceName === 'Attendance') existing.inAttendance = true;
                    if (sourceName === 'Evaluation') existing.inEvaluation = true;
                    break;
                }
            }

            if (!foundDuplicate) {
                const key = cEmail || (cPhone ? `phone_key_${cPhone}` : `name_key_${cName.toLowerCase()}`);
                uniqueMap[key] = {
                    Name: cName,
                    Email: cEmail,
                    Phone: cPhone,
                    Sex: cSex,
                    inAttendance: sourceName === 'Attendance',
                    inEvaluation: sourceName === 'Evaluation',
                    rawData: { ...row }
                };
            }
        });
    }
    
    extractRecords(state.attendanceData, 'Attendance');
    extractRecords(state.evaluationData, 'Evaluation');
    
    state.duplicatesLog = buildDuplicateLogs(auditRecords);
    state.cleanedParticipants = Object.values(uniqueMap).sort((a, b) => a.Name.localeCompare(b.Name));
    
    // Sector membership helper
    function checkSectorMembership(row, sectorType) {
        if (!row) return false;
        const normalize = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        
        for (const [key, val] of Object.entries(row)) {
            const normKey = normalize(key);
            const normVal = normalize(val);
            
            if (sectorType === 'pwd' && (normKey === 'pwd' || normKey === 'personwithdisability' || normKey.includes('pwd'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal === 'pwd') return true;
            }
            if (sectorType === 'osy' && (normKey === 'osy' || normKey.includes('outofschool') || normKey.includes('schoolyouth'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal === 'osy') return true;
            }
            if (sectorType === 'student' && (normKey === 'student' || normKey === 'students' || normKey.includes('student'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal === 'student') return true;
            }
            if (sectorType === 'ip' && (normKey === 'ip' || normKey.includes('indigenous') || normKey.includes('indigenouspeople'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal === 'ip' || normVal.includes('indigenous')) return true;
            }
            if (sectorType === 'teacher' && (normKey.includes('teacher') || normKey.includes('educator') || normKey.includes('faculty'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal.includes('teacher') || normVal.includes('educator')) return true;
            }
            if (sectorType === 'senior' && (normKey.includes('senior') || normKey.includes('seniorcitizen') || normKey === 'sc')) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal.includes('senior')) return true;
            }
            if (sectorType === 'lgbt' && (normKey === 'lgbt' || normKey === 'lgbtq' || normKey === 'lgbtqia' || normKey.includes('lgbt') || normKey.includes('sexualorientation') || normKey.includes('genderidentity') || normKey.includes('sogie'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal === 'lgbt' || normVal.includes('lgbt') || normVal.includes('lesbian') || normVal.includes('gay') || normVal.includes('bisexual') || normVal.includes('transgender') || normVal.includes('queer')) return true;
            }
            if (sectorType === 'others' && (normKey === 'other' || normKey === 'others' || normKey.includes('othersector') || normKey.includes('othersspecify') || normKey.includes('specify'))) {
                if (normVal === 'yes' || normVal === 'y' || normVal === 'true' || normVal === '1' || normVal.includes('other') || normVal.includes('specify') || normVal.includes('solo') || normVal.includes('parent')) return true;
            }
            
            if (normKey.includes('sector') || normKey.includes('classification') || normKey.includes('clienttype') || normKey.includes('category') || normKey.includes('group')) {
                if (sectorType === 'pwd' && (normVal.includes('pwd') || normVal.includes('disability') || normVal.includes('disabled'))) return true;
                if (sectorType === 'osy' && (normVal.includes('osy') || normVal.includes('outofschool') || normVal.includes('schoolyouth'))) return true;
                if (sectorType === 'student' && (normVal.includes('student') || normVal.includes('undergrad'))) return true;
                if (sectorType === 'ip' && (normVal.includes('indigenous') || normVal.includes('ip') || normVal === 'culturalminority')) return true;
                if (sectorType === 'teacher' && (normVal.includes('teacher') || normVal.includes('educator') || normVal.includes('faculty') || normVal.includes('instructor'))) return true;
                if (sectorType === 'senior' && (normVal.includes('senior') || normVal.includes('citizen') || normVal.includes('elderly'))) return true;
                if (sectorType === 'lgbt' && (normVal.includes('lgbt') || normVal.includes('lesbian') || normVal.includes('gay') || normVal.includes('bisexual') || normVal.includes('transgender') || normVal.includes('queer') || normVal.includes('sogie'))) return true;
                if (sectorType === 'others' && (normVal.includes('other') || normVal.includes('specify') || normVal.includes('solo') || normVal.includes('parent') || normVal.includes('pregnant') || normVal.includes('lactating'))) return true;
            }
        }
        return false;
    }

    // Sector category detector
    function getSectorCategory(row) {
        if (!row) return 'Others';
        const normalize = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        
        for (const [key, val] of Object.entries(row)) {
            const normKey = normalize(key);
            const normVal = normalize(val);
            
            // Target columns containing sector, category, classification, clienttype, agencytype, officetype, category
            if (normKey.includes('sector') || 
                normKey.includes('classification') || 
                normKey.includes('clienttype') || 
                normKey.includes('agencytype') || 
                normKey.includes('officetype') || 
                normKey.includes('typeofoffice') || 
                normKey.includes('organizationtype') ||
                normKey === 'category' ||
                normKey.includes('category')) {
                
                if (normVal === 'nga' || 
                    normVal === 'gocc' || 
                    normVal.includes('gocc') || 
                    normVal.includes('nationalgovernment') || 
                    normVal.includes('nationalagency')) {
                    return 'NGA';
                }
                if (normVal === 'lgu' || 
                    normVal === 'lgus' || 
                    normVal.includes('localgovernment') || 
                    normVal.includes('municip') || 
                    normVal.includes('provinc') || 
                    normVal.includes('barangay')) {
                    return 'LGU';
                }
                if (normVal === 'suc' || 
                    normVal === 'luc' || 
                    normVal === 'sucs' || 
                    normVal === 'lucs' || 
                    normVal.includes('suc') || 
                    normVal.includes('luc') || 
                    normVal.includes('stateuniversity') || 
                    normVal.includes('statecollege') || 
                    normVal.includes('localuniversity') || 
                    normVal.includes('localcollege') ||
                    normVal.includes('statecolleges') || 
                    normVal.includes('localcolleges')) {
                    return 'SUC';
                }
                
                if (normVal) {
                    return 'Others';
                }
            }
        }
        
        for (const val of Object.values(row)) {
            const normVal = normalize(val);
            if (normVal === 'nga' || normVal === 'gocc' || normVal.includes('nationalgovernment') || normVal.includes('nationalagency')) {
                return 'NGA';
            }
            if (normVal === 'lgu' || normVal === 'lgus' || normVal.includes('localgovernment')) {
                return 'LGU';
            }
            if (normVal === 'suc' || normVal === 'luc' || normVal === 'sucs' || normVal === 'lucs' || normVal.includes('stateuniversity') || normVal.includes('statecollege') || normVal.includes('localuniversity') || normVal.includes('localcollege')) {
                return 'SUC';
            }
        }
        
        return 'Others';
    }

    // Tabulate Stats
    let totalUnique = state.cleanedParticipants.length;
    let completedBoth = 0;
    let attendanceOnly = 0;
    let evaluationOnly = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let unspecifiedCount = 0;
    
    // Special Sector counters
    let specSectors = {
        pwd: { m: 0, f: 0, tot: 0 },
        osy: { m: 0, f: 0, tot: 0 },
        students: { m: 0, f: 0, tot: 0 },
        ip: { m: 0, f: 0, tot: 0 },
        teacher: { m: 0, f: 0, tot: 0 },
        senior: { m: 0, f: 0, tot: 0 },
        lgbt: { m: 0, f: 0, tot: 0 },
        others: { m: 0, f: 0, tot: 0 }
    };
    
    // Sector Category counters
    let sectorCats = {
        NGA: { m: 0, f: 0 },
        LGU: { m: 0, f: 0 },
        SUC: { m: 0, f: 0 },
        Others: { m: 0, f: 0 }
    };
    
    // Issued certificates
    let certsCount = { m: 0, f: 0, tot: 0 };
    
    state.cleanedParticipants.forEach(p => {
        if (p.inAttendance && p.inEvaluation) completedBoth++;
        else if (p.inAttendance) attendanceOnly++;
        else if (p.inEvaluation) evaluationOnly++;
        
        const isMale = p.Sex === 'Male';
        const isFemale = p.Sex === 'Female';
        
        if (isMale) maleCount++;
        else if (isFemale) femaleCount++;
        else unspecifiedCount++;
        
        // 1. Special Social Sector Group checking
        const isPwd = checkSectorMembership(p.rawData, 'pwd');
        const isOsy = checkSectorMembership(p.rawData, 'osy');
        const isStudent = checkSectorMembership(p.rawData, 'student');
        const isIp = checkSectorMembership(p.rawData, 'ip');
        const isTeacher = checkSectorMembership(p.rawData, 'teacher');
        const isSenior = checkSectorMembership(p.rawData, 'senior');
        const isLgbt = checkSectorMembership(p.rawData, 'lgbt');
        const isOthers = checkSectorMembership(p.rawData, 'others');
        
        if (isPwd) {
            specSectors.pwd.tot++;
            if (isMale) specSectors.pwd.m++;
            if (isFemale) specSectors.pwd.f++;
        }
        if (isOsy) {
            specSectors.osy.tot++;
            if (isMale) specSectors.osy.m++;
            if (isFemale) specSectors.osy.f++;
        }
        if (isStudent) {
            specSectors.students.tot++;
            if (isMale) specSectors.students.m++;
            if (isFemale) specSectors.students.f++;
        }
        if (isIp) {
            specSectors.ip.tot++;
            if (isMale) specSectors.ip.m++;
            if (isFemale) specSectors.ip.f++;
        }
        if (isTeacher) {
            specSectors.teacher.tot++;
            if (isMale) specSectors.teacher.m++;
            if (isFemale) specSectors.teacher.f++;
        }
        if (isSenior) {
            specSectors.senior.tot++;
            if (isMale) specSectors.senior.m++;
            if (isFemale) specSectors.senior.f++;
        }
        if (isLgbt) {
            specSectors.lgbt.tot++;
            if (isMale) specSectors.lgbt.m++;
            if (isFemale) specSectors.lgbt.f++;
        }
        // Fallback: if not matched by any known sector, count as 'Others'
        const matchedAny = isPwd || isOsy || isStudent || isIp || isTeacher || isSenior || isLgbt;
        if (isOthers || !matchedAny) {
            specSectors.others.tot++;
            if (isMale) specSectors.others.m++;
            if (isFemale) specSectors.others.f++;
        }
        
        // 2. Sector Category Classification checking
        const cat = getSectorCategory(p.rawData);
        if (isMale) sectorCats[cat].m++;
        if (isFemale) sectorCats[cat].f++;
        
        // 3. Certificates Issued (submitted Evaluation) checking
        if (p.inEvaluation) {
            certsCount.tot++;
            if (isMale) certsCount.m++;
            if (isFemale) certsCount.f++;
        }
    });
    
    // Write Stats to DOM
    document.getElementById('stat-total-unique').textContent = totalUnique;
    document.getElementById('stat-completed-both').textContent = completedBoth;
    
    const pct = totalUnique > 0 ? Math.round((completedBoth / totalUnique) * 100) : 0;
    document.getElementById('stat-completed-percent').textContent = `${pct}% of total unique participants`;
    
    // Write Special Sectors to DOM
    document.getElementById('sector-pwd-val').textContent = specSectors.pwd.tot;
    document.getElementById('sector-pwd-m').textContent = specSectors.pwd.m;
    document.getElementById('sector-pwd-f').textContent = specSectors.pwd.f;
    document.getElementById('card-sector-pwd').classList.toggle('has-data', specSectors.pwd.tot > 0);
    
    document.getElementById('sector-osy-val').textContent = specSectors.osy.tot;
    document.getElementById('sector-osy-m').textContent = specSectors.osy.m;
    document.getElementById('sector-osy-f').textContent = specSectors.osy.f;
    document.getElementById('card-sector-osy').classList.toggle('has-data', specSectors.osy.tot > 0);
    
    document.getElementById('sector-students-val').textContent = specSectors.students.tot;
    document.getElementById('sector-students-m').textContent = specSectors.students.m;
    document.getElementById('sector-students-f').textContent = specSectors.students.f;
    document.getElementById('card-sector-students').classList.toggle('has-data', specSectors.students.tot > 0);
    
    document.getElementById('sector-ip-val').textContent = specSectors.ip.tot;
    document.getElementById('sector-ip-m').textContent = specSectors.ip.m;
    document.getElementById('sector-ip-f').textContent = specSectors.ip.f;
    document.getElementById('card-sector-ip').classList.toggle('has-data', specSectors.ip.tot > 0);
    
    document.getElementById('sector-teacher-val').textContent = specSectors.teacher.tot;
    document.getElementById('sector-teacher-m').textContent = specSectors.teacher.m;
    document.getElementById('sector-teacher-f').textContent = specSectors.teacher.f;
    document.getElementById('card-sector-teacher').classList.toggle('has-data', specSectors.teacher.tot > 0);
    
    document.getElementById('sector-senior-val').textContent = specSectors.senior.tot;
    document.getElementById('sector-senior-m').textContent = specSectors.senior.m;
    document.getElementById('sector-senior-f').textContent = specSectors.senior.f;
    document.getElementById('card-sector-senior').classList.toggle('has-data', specSectors.senior.tot > 0);

    document.getElementById('sector-lgbt-val').textContent = specSectors.lgbt.tot;
    document.getElementById('sector-lgbt-m').textContent = specSectors.lgbt.m;
    document.getElementById('sector-lgbt-f').textContent = specSectors.lgbt.f;
    document.getElementById('card-sector-lgbt').classList.toggle('has-data', specSectors.lgbt.tot > 0);

    document.getElementById('sector-others-val').textContent = specSectors.others.tot;
    document.getElementById('sector-others-m').textContent = specSectors.others.m;
    document.getElementById('sector-others-f').textContent = specSectors.others.f;
    document.getElementById('card-sector-others').classList.toggle('has-data', specSectors.others.tot > 0);

    // Write Sector Categories to DOM
    document.getElementById('rep-nga-male').textContent = sectorCats.NGA.m;
    document.getElementById('rep-nga-female').textContent = sectorCats.NGA.f;
    
    document.getElementById('rep-lgu-male').textContent = sectorCats.LGU.m;
    document.getElementById('rep-lgu-female').textContent = sectorCats.LGU.f;
    
    document.getElementById('rep-suc-male').textContent = sectorCats.SUC.m;
    document.getElementById('rep-suc-female').textContent = sectorCats.SUC.f;
    
    document.getElementById('rep-others-male').textContent = sectorCats.Others.m;
    document.getElementById('rep-others-female').textContent = sectorCats.Others.f;
    
    // Write Certificates issued to DOM
    document.getElementById('rep-certs-total').textContent = certsCount.tot;
    document.getElementById('rep-certs-male').textContent = certsCount.m;
    document.getElementById('rep-certs-female').textContent = certsCount.f;
    
    // Create new Lucide icons inside cleaner-reports-grid
    lucide.createIcons({ node: document.getElementById('cleaner-reports-grid') });
    
    const duplicatesCount = state.duplicatesLog.length;
    document.getElementById('stat-total-duplicates').textContent = duplicatesCount;
    
    document.getElementById('audit-attendance-only-count').textContent = attendanceOnly;
    document.getElementById('audit-evaluation-only-count').textContent = evaluationOnly;
    
    const malePct = totalUnique > 0 ? Math.round((maleCount / totalUnique) * 100) : 0;
    const femalePct = totalUnique > 0 ? Math.round((femaleCount / totalUnique) * 100) : 0;
    const unspecifiedPct = totalUnique > 0 ? Math.round((unspecifiedCount / totalUnique) * 100) : 0;
    
    document.getElementById('male-percent-lbl').textContent = `${malePct}% (${maleCount})`;
    document.getElementById('male-bar-fill').style.width = `${malePct}%`;
    
    document.getElementById('female-percent-lbl').textContent = `${femalePct}% (${femaleCount})`;
    document.getElementById('female-bar-fill').style.width = `${femalePct}%`;
    
    const unspecifiedRow = document.getElementById('unspecified-demographic-row');
    if (unspecifiedCount > 0) {
        unspecifiedRow.style.display = 'flex';
        document.getElementById('unspecified-percent-lbl').textContent = `${unspecifiedPct}% (${unspecifiedCount})`;
        document.getElementById('unspecified-bar-fill').style.width = `${unspecifiedPct}%`;
    } else {
        unspecifiedRow.style.display = 'none';
    }
    
    // Render Duplicate Logs
    const logList = document.getElementById('duplicate-logs-list');
    logList.innerHTML = '';
    if (state.duplicatesLog.length > 0) {
        state.duplicatesLog.forEach(dup => {
            const item = document.createElement('div');
            item.className = 'duplicate-log-item';
            const contactParts = [];
            if (dup.email) contactParts.push(dup.email);
            if (dup.phone) contactParts.push(dup.phone);
            const contactText = contactParts.length ? `${contactParts.join(' • ')} • ` : '';
            item.innerHTML = `
                <div class="dup-info">
                    <span class="dup-name">${dup.name || dup.value}</span>
                    <span class="dup-email">${contactText}${dup.detail} • Found in: ${dup.source}</span>
                </div>
                <span class="dup-badge">${dup.type}</span>
            `;
            logList.appendChild(item);
        });
    } else {
        logList.innerHTML = '<div style="color: var(--text-muted); font-size: 0.9rem; padding: 1rem; text-align: center;">No duplicate names, emails, or mobile numbers found.</div>';
    }

    // Set tab preview counts
    document.getElementById('tab-count-unique').textContent = totalUnique;
    document.getElementById('tab-count-completed').textContent = completedBoth;

    // Render Preview Table
    renderCleanerPreviewTable();
    
    // Render Required Data Table
    renderRequiredDataTable();
    
    // Render Foot Traffic Table
    renderFootTrafficTable();
    
    // Show sections
    document.getElementById('cleaner-empty-state').classList.add('hidden');
    document.getElementById('cleaner-dashboard').classList.remove('hidden');
    document.getElementById('cleaner-actions-card').classList.remove('hidden');
    
    const loadedForms = [
        state.attendanceData.length > 0 ? 'attendance' : '',
        state.evaluationData.length > 0 ? 'evaluation' : ''
    ].filter(Boolean).join(' and ');
    showToast(`${capitalizeWord(loadedForms)} data cleaned and updated successfully!`, 'success');
}

function renderCleanerPreviewTable() {
    const tbody = document.getElementById('preview-table-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    const tab = state.previewActiveTab;
    let targetList = [];
    
    if (tab === 'unique') {
        targetList = state.cleanedParticipants;
    } else {
        targetList = state.cleanedParticipants.filter(p => p.inAttendance && p.inEvaluation);
    }
    
    if (targetList.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 2rem;">
                    No records found in this list.
                </td>
            </tr>
        `;
        return;
    }
    
    targetList.forEach(p => {
        const row = document.createElement('tr');
        
        let statusClass = '';
        let statusText = '';
        
        if (p.inAttendance && p.inEvaluation) {
            statusClass = 'both';
            statusText = 'Completed Both';
        } else if (p.inAttendance) {
            statusClass = 'attendance';
            statusText = 'Attendance Only';
        } else if (p.inEvaluation) {
            statusClass = 'evaluation';
            statusText = 'Evaluation Only';
        }
        
        const emailVal = p.Email ? p.Email : '<span style="color: var(--text-muted); font-style: italic;">No Email</span>';
        const genderVal = p.Sex ? p.Sex : '<span style="color: var(--text-muted);">—</span>';
        
        row.innerHTML = `
            <td style="font-weight: 600; color: var(--text-main);">${p.Name}</td>
            <td>${emailVal}</td>
            <td>${genderVal}</td>
            <td><span class="status-pill ${statusClass}">${statusText}</span></td>
        `;
        tbody.appendChild(row);
    });
}

function downloadCleanedCSV() {
    if (state.cleanedParticipants.length === 0) return;
    
    let csvContent = "\uFEFF"; // Add UTF-8 BOM for Excel formatting
    csvContent += "Name,Email,Gender,Status\n";
    
    state.cleanedParticipants.forEach(p => {
        const nameEscaped = `"${p.Name.replace(/"/g, '""')}"`;
        const emailEscaped = `"${p.Email.replace(/"/g, '""')}"`;
        const sex = p.Sex || '';
        
        let status = '';
        if (p.inAttendance && p.inEvaluation) status = 'Completed Both';
        else if (p.inAttendance) status = 'Attendance Only';
        else if (p.inEvaluation) status = 'Evaluation Only';
        
        csvContent += `${nameEscaped},${emailEscaped},${sex},${status}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cleaned_recipients_list.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast('Cleaned CSV file downloaded successfully!', 'success');
}

function downloadPreviewListCSV() {
    const tab = state.previewActiveTab;
    let targetList = [];

    if (tab === 'unique') {
        targetList = state.cleanedParticipants;
    } else {
        targetList = state.cleanedParticipants.filter(p => p.inAttendance && p.inEvaluation);
    }

    if (targetList.length === 0) {
        showToast('No data to download!', 'error');
        return;
    }

    let csvContent = "\uFEFF"; // Add UTF-8 BOM for Excel formatting
    csvContent += "Name,Email,Gender,Status\n";

    targetList.forEach(p => {
        const nameEscaped = `"${p.Name.replace(/"/g, '""')}"`;
        const emailEscaped = `"${p.Email.replace(/"/g, '""')}"`;
        const sex = p.Sex || '';

        let status = '';
        if (p.inAttendance && p.inEvaluation) status = 'Completed Both';
        else if (p.inAttendance) status = 'Attendance Only';
        else if (p.inEvaluation) status = 'Evaluation Only';

        csvContent += `${nameEscaped},${emailEscaped},${sex},${status}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = tab === 'unique' ? 'unique_participants_list.csv' : 'completed_participants_list.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(tab === 'unique' ? 'Unique participants CSV downloaded!' : 'Completed participants CSV downloaded!', 'success');
}

function switchStep(step) {
    if (step !== 1 && step !== 2) return;

    if (step === 2 && state.cleanedParticipants.length === 0) {
        showToast('Please clean and integrate CSV records in Step 1 first.', 'error');
        return;
    }
    
    state.currentStep = step;
    
    const node1 = document.getElementById('step-node-1');
    const node2 = document.getElementById('step-node-2');
    const line1 = document.getElementById('step-line-1');
    
    // Reset all states
    node1.classList.remove('active', 'completed');
    node2.classList.remove('active', 'completed');
    line1.classList.remove('active');
    document.getElementById('step-1-screen').classList.add('hidden');
    document.getElementById('step-2-screen').classList.add('hidden');
    document.getElementById('procurement-screen').classList.add('hidden');
    
    if (step === 1) {
        node1.classList.add('active');
        document.getElementById('step-1-screen').classList.remove('hidden');
        showToast('Viewing Step 1 Dashboard', 'success');
    } else if (step === 2) {
        node1.classList.add('completed');
        node2.classList.add('active');
        line1.classList.add('active');
        document.getElementById('step-2-screen').classList.remove('hidden');
        portCleanedDataToDesigner();
        showToast('Viewing Step 2 Designer', 'success');
    }
    
    lucide.createIcons();
}

function setupProcurementHandlers() {
    const openButton = document.getElementById('btn-open-procurement');
    const returnButton = document.getElementById('btn-return-to-certificates');
    const procurementType = document.getElementById('procurement-type');

    if (!openButton || !returnButton || !procurementType) return;

    openButton.addEventListener('click', showProcurementScreen);
    returnButton.addEventListener('click', () => switchStep(state.currentStep || 1));
    procurementType.addEventListener('change', renderProcurementRequirements);

    renderProcurementRequirements();
}

function showProcurementScreen() {
    document.getElementById('step-1-screen').classList.add('hidden');
    document.getElementById('step-2-screen').classList.add('hidden');
    document.getElementById('procurement-screen').classList.remove('hidden');

    document.getElementById('step-node-1').classList.remove('active', 'completed');
    document.getElementById('step-node-2').classList.remove('active', 'completed');
    document.getElementById('step-line-1').classList.remove('active');

    const procurementType = document.getElementById('procurement-type');
    if (!procurementType.value) {
        procurementType.value = 'honoraria-rp';
    }

    renderProcurementRequirements();
    showToast('Viewing Procurement requirements', 'success');
    lucide.createIcons();
}

function renderProcurementRequirements() {
    const selectedType = document.getElementById('procurement-type').value;
    const title = document.getElementById('procurement-requirements-title');
    const count = document.getElementById('procurement-requirements-count');
    const list = document.getElementById('procurement-requirements-list');
    const requirementSet = procurementRequirements[selectedType];

    if (!requirementSet) {
        title.textContent = 'Select a procurement type';
        count.textContent = '0 documents';
        list.innerHTML = '<li class="requirements-empty">Choose a procurement type to view the required documents.</li>';
        return;
    }

    title.textContent = requirementSet.title;
    count.textContent = `${requirementSet.items.length} documents`;
    list.innerHTML = '';

    requirementSet.items.forEach(item => {
        const listItem = document.createElement('li');
        listItem.textContent = item;
        list.appendChild(listItem);
    });
}

function portCleanedDataToDesigner() {
    // Port cleaned participants as csvData
    state.csvData = state.cleanedParticipants;
    state.csvHeaders = ['Name', 'Email'];
    state.previewIndex = 0;
    
    // Update badge visually
    const csvBadge = document.getElementById('csv-file-badge');
    document.getElementById('csv-filename').textContent = "Cleaned_List_Imported.csv";
    csvBadge.classList.remove('hidden');
    
    // Refresh canvas and controls
    setupDefaultElements();
    populateDropdowns();
    setupPreviewControls();
    checkSetupState();
    
    showToast('Cleaned recipient list loaded into designer!', 'success');
}

function getFieldValue(rawData, possibleKeys) {
    const normalizeKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedEntries = Object.entries(rawData).map(([key, value]) => [normalizeKey(key), value]);

    for (const key of possibleKeys) {
        if (rawData[key] !== undefined && rawData[key] !== null && rawData[key] !== '') {
            return rawData[key];
        }

        const normalizedKey = normalizeKey(key);
        const match = normalizedEntries.find(([candidateKey, value]) =>
            candidateKey === normalizedKey && value !== undefined && value !== null && value !== ''
        );
        if (match) return match[1];
    }
    return '';
}

function toProperCase(value) {
    const text = String(value || '').trim().replace(/\s+/g, ' ');
    if (!text) return '';

    return text
        .toLowerCase()
        .replace(/\b([a-z])([a-z']*)/g, (_, first, rest) => first.toUpperCase() + rest);
}

function toProperCaseOrNA(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    if (['n/a', 'na'].includes(text.toLowerCase())) return 'N/A';
    return toProperCase(text);
}

function extractRequiredData(participant, index) {
    const rawData = participant.rawData || {};
    
    // Extract name components
    let lastName = '';
    let firstName = '';
    let middleName = '';
    
    // Try separate name fields first
    const lastNameKeys = ['Last Name', 'LastName', 'last_name', 'lastname', 'Surname', 'Apelyido', 'Last'];
    const firstNameKeys = ['First Name', 'FirstName', 'first_name', 'firstname', 'Given Name', 'GivenName', 'First', 'First Name (e.g., Juan)'];
    const middleNameKeys = ['Middle Name', 'MiddleName', 'middle_name', 'middlename', 'Middle Initial', 'MiddleInitial', 'middle_initial', 'Middle', 'Middle Initial (e.g., M.)'];
    
    lastName = getFieldValue(rawData, lastNameKeys);
    firstName = getFieldValue(rawData, firstNameKeys);
    middleName = getFieldValue(rawData, middleNameKeys);
    
    // Helper to format middle initial - always return initial
    function formatMiddle(mid) {
        if (!mid) return '';
        const m = String(mid).trim();
        if (!m) return '';
        if (['n/a', 'na', 'none', 'not applicable'].includes(m.toLowerCase())) return '';
        // Take first character and add period
        return m.charAt(0).toUpperCase() + '.';
    }

    // If separate fields not found, try to split the full name
    if (!lastName || !firstName) {
        const fullNameKeys = ['Full Name', 'FullName', 'full_name', 'fullname', 'Name', 'Participant Name'];
        const fullName = getFieldValue(rawData, fullNameKeys) || participant.Name || '';
        
        if (fullName) {
            // Try to split if it's in "Last, First" format (keep ALL after comma as first name)
            if (fullName.includes(',')) {
                const parts = fullName.split(',');
                lastName = parts[0].trim();
                firstName = parts.slice(1).join(' ').trim();
            } else {
                // Otherwise split by spaces and try to guess
                const nameParts = fullName.trim().split(/\s+/);
                if (nameParts.length === 1) {
                    firstName = nameParts[0];
                } else if (nameParts.length === 2) {
                    firstName = nameParts[0];
                    lastName = nameParts[1];
                } else {
                    firstName = nameParts[0];
                    middleName = nameParts.slice(1, -1).join(' ');
                    lastName = nameParts[nameParts.length - 1];
                }
            }
        }
    }

    // Remove trailing middle initial from first name
    function stripTrailingInitial(name) {
        if (!name) return name;
        // Match trailing " X." or " X" (space followed by 1 letter and optional period)
        return name.trim().replace(/\s+[A-Za-z]\.?$/, '').trim();
    }
    firstName = stripTrailingInitial(firstName);

    // Format middle name to initial
    middleName = formatMiddle(middleName);
    
    // Extract other fields
    const courseAttended = getFieldValue(rawData, ['Title of Session Attended:', 'Title of Session Attended', 'Course Attended', 'Course', 'Training', 'Workshop', 'Activity', 'Event', 'Program']);
    const age = getFieldValue(rawData, ['Age', 'age']);
    const sexGender = getFieldValue(rawData, ['Sex', 'Gender', 'sex_gender', 'Sex/Gender']) || participant.Sex || '';
    const mobileNumber = getFieldValue(rawData, ['Mobile Number', 'MobileNumber', 'mobile_number', 'Contact Number', 'ContactNumber', 'contact_number', 'Phone', 'Phone Number', 'Cellphone']);
    const emailAddress = getFieldValue(rawData, ['Email Address', 'EmailAddress', 'email_address', 'Email', 'email']) || participant.Email || '';
    
    // Handle region/province: check both Province and Region fields
    const provinceValue = getFieldValue(rawData, ['Province', 'province']);
    let region = getFieldValue(rawData, ['Region', 'region']);
    
    // Determine region based on province
    const caragaProvinces = ['surigao del sur', 'surigao del norte', 'agusan del sur', 'agusan del norte', 'dinagat islands'];
    const normalizedProvince = provinceValue ? provinceValue.toLowerCase().trim() : '';
    
    if (caragaProvinces.includes(normalizedProvince)) {
        region = 'Caraga';
    } else if (!region || region.toLowerCase() === 'other province') {
        region = 'Other Province';
    }
    
    const congressionalDistrict = getFieldValue(rawData, ['Congressional District', 'CongressionalDistrict', 'congressional_district', 'District', 'district']);
    const cityMunicipality = getFieldValue(rawData, ['City/Municipality', 'CityMunicipality', 'city_municipality', 'City', 'Municipality', 'City Municipality']);
    const category = getFieldValue(rawData, ['Category', 'category', 'Sector', 'sector', 'Classification', 'classification']);
    
    // Handle agency_org: check "Agency/Office: write N/A if not applicable" field first
    let agencyOrg = getFieldValue(rawData, ['Agency/Office: write N/A if not applicable', 'Agency/Office', 'AgencyOrg', 'agency_org', 'Agency', 'agency', 'Organization', 'organization', 'Office', 'office', 'Institution', 'institution']);
    if (!agencyOrg || agencyOrg.trim().toLowerCase() === 'n/a' || agencyOrg.trim().toLowerCase() === 'na') {
        agencyOrg = 'N/A';
    }
    
    const positionDesignation = getFieldValue(rawData, ['Position Designation', 'PositionDesignation', 'position_designation', 'Position', 'position', 'Designation', 'designation', 'Job Title', 'JobTitle']);
    const createdAt = getFieldValue(rawData, ['Created At', 'CreatedAt', 'created_at', 'Date Submitted', 'DateSubmitted', 'date_submitted', 'Submission Date', 'Timestamp', 'timestamp']) || new Date().toISOString().split('T')[0];
    
    return {
        id: index + 1,
        course_attended: toProperCase(courseAttended),
        last_name: toProperCase(lastName),
        first_name: toProperCase(firstName),
        middle_name: middleName,
        age: age,
        sex_gender: toProperCase(sexGender),
        mobile_number: mobileNumber,
        email_address: emailAddress,
        region: toProperCase(region),
        congressional_district: toProperCase(congressionalDistrict),
        city_municipality: toProperCase(cityMunicipality),
        category: toProperCase(category),
        agency_org: toProperCaseOrNA(agencyOrg),
        position_designation: toProperCase(positionDesignation),
        created_at: createdAt
    };
}

function getAllRequiredData() {
    const allData = state.cleanedParticipants.map((p, index) => extractRequiredData(p, index));
    
    // Find most common course attended
    const courseCounts = {};
    allData.forEach(d => {
        if (d.course_attended && d.course_attended.trim()) {
            courseCounts[d.course_attended] = (courseCounts[d.course_attended] || 0) + 1;
        }
    });
    
    let defaultCourse = 'Data Privacy Awareness';
    if (Object.keys(courseCounts).length > 0) {
        defaultCourse = Object.keys(courseCounts).reduce((a, b) => 
            (courseCounts[a] || 0) > (courseCounts[b] || 0) ? a : b
        );
    }
    
    // Fill in blank courses
    return allData.map(d => ({
        ...d,
        course_attended: d.course_attended && d.course_attended.trim() ? d.course_attended : defaultCourse
    }));
}

function renderRequiredDataTable() {
    const tbody = document.getElementById('required-data-table-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (state.cleanedParticipants.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="16" style="text-align: center; color: var(--text-muted); padding: 2rem;">
                    Upload attendance, evaluation, or both CSV files to preview data.
                </td>
            </tr>
        `;
        return;
    }
    
    const allData = getAllRequiredData();
    
    allData.forEach(data => {
        const row = document.createElement('tr');
        
        row.innerHTML = `
            <td>${data.id}</td>
            <td>${data.course_attended}</td>
            <td>${data.last_name || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.first_name || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.middle_name || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.age || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.sex_gender || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.mobile_number || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.email_address || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.region || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.congressional_district || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.city_municipality || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.category || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.agency_org || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.position_designation || '<span style="color: var(--text-muted);">—</span>'}</td>
            <td>${data.created_at}</td>
        `;
        
        tbody.appendChild(row);
    });
}

function downloadRequiredDataCSV() {
    if (state.cleanedParticipants.length === 0) return;
    
    let csvContent = "\uFEFF"; // UTF-8 BOM for Excel
    csvContent += "id,course_attended,last_name,first_name,middle_name,age,sex_gender,mobile_number,email_address,region,congressional_district,city_municipality,category,agency_org,position_designation,created_at\n";
    
    const allData = getAllRequiredData();
    
    allData.forEach(data => {
        // Escape CSV fields
        const escapeCSV = (field) => {
            if (field === undefined || field === null) return '';
            const str = String(field);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };
        
        csvContent += `${data.id},${escapeCSV(data.course_attended)},${escapeCSV(data.last_name)},${escapeCSV(data.first_name)},${escapeCSV(data.middle_name)},${escapeCSV(data.age)},${escapeCSV(data.sex_gender)},${escapeCSV(data.mobile_number)},${escapeCSV(data.email_address)},${escapeCSV(data.region)},${escapeCSV(data.congressional_district)},${escapeCSV(data.city_municipality)},${escapeCSV(data.category)},${escapeCSV(data.agency_org)},${escapeCSV(data.position_designation)},${escapeCSV(data.created_at)}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "participant_data_export.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast('Participant data CSV downloaded successfully!', 'success');
}

function loadCleanerDemoData() {
    const btn = document.getElementById('btn-load-clean-demo');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin" style="width:14px;height:14px;vertical-align:middle;margin-right:0.25rem;"></i> Loading...';
    lucide.createIcons({ node: btn });
    
    // Mock Data
    const mockAttendance = [
        { 
            "Full Name": "Alexander Mercer", 
            "Email Address": "alex@mercer.com", 
            "Sex": "Male", 
            "Sector": "SUC", 
            "Student": "Yes", 
            "LGBT": "Yes",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "28",
            "Mobile Number": "09171234567",
            "Region": "NCR",
            "Congressional District": "1st District",
            "City/Municipality": "Manila",
            "Agency/Org": "State University",
            "Position Designation": "Student",
            "Created At": "2026-05-20"
        },
        { 
            "Full Name": "dr. sarah connor", 
            "Email Address": "sarah@connor.com", 
            "Sex": "female", 
            "Sector": "NGA", 
            "Senior Citizen": "Yes",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "55",
            "Mobile Number": "09189876543",
            "Region": "Region III",
            "Congressional District": "2nd District",
            "City/Municipality": "San Fernando",
            "Agency/Org": "National Government Agency",
            "Position Designation": "Director",
            "Created At": "2026-05-20"
        },
        { 
            "Full Name": "Bruce Wayne", 
            "Email Address": "bruce@wayne.com", 
            "Sex": "M", 
            "Sector": "Others", 
            "PWD": "Yes",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "35",
            "Mobile Number": "09194567890",
            "Region": "Region IV-A",
            "Congressional District": "3rd District",
            "City/Municipality": "Quezon City",
            "Agency/Org": "Wayne Foundation",
            "Position Designation": "CEO",
            "Created At": "2026-05-21"
        },
        { 
            "Full Name": "Princess Diana", 
            "Email Address": "diana@amazon.org", 
            "Sex": "F", 
            "Sector": "Others", 
            "Indigenous People": "Yes", 
            "Other Sector": "Solo Parent",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "30",
            "Mobile Number": "09201234567",
            "Region": "Region VI",
            "Congressional District": "1st District",
            "City/Municipality": "Iloilo City",
            "Agency/Org": "Amazon Foundation",
            "Position Designation": "Advocate",
            "Created At": "2026-05-21"
        },
        // Duplicate row in Attendance
        { 
            "Full Name": "Alexander Mercer", 
            "Email Address": "alex@mercer.com", 
            "Sex": "Male", 
            "Sector": "SUC", 
            "Student": "Yes", 
            "LGBT": "Yes",
            "Course Attended": "Digital Literacy Workshop"
        },
        // Attendance only
        { 
            "Full Name": "Tony Stark", 
            "Email Address": "tony@stark.com", 
            "Sex": "Male", 
            "Sector": "LGU", 
            "Teacher": "Yes",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "45",
            "Mobile Number": "09217654321",
            "Region": "Region VII",
            "Congressional District": "2nd District",
            "City/Municipality": "Cebu City",
            "Agency/Org": "Local Government Unit",
            "Position Designation": "Teacher",
            "Created At": "2026-05-22"
        }
    ];
    
    const mockEvaluation = [
        { 
            "Name": "Alexander Mercer", 
            "Email": "alex@mercer.com", 
            "Sex": "Male", 
            "Sector": "SUC", 
            "Student": "Yes", 
            "LGBT": "Yes", 
            "Feedback": "Excellent workshop!"
        },
        { 
            "Name": "Sarah Connor", 
            "Email": "sarah@connor.com", 
            "Sex": "Female", 
            "Sector": "NGA", 
            "Senior Citizen": "Yes", 
            "Feedback": "Very informative."
        },
        { 
            "Name": "Bruce Wayne", 
            "Email": "bruce@wayne.com", 
            "Sex": "Male", 
            "Sector": "Others", 
            "PWD": "Yes", 
            "Feedback": "10/10."
        },
        { 
            "Name": "Diana Prince", 
            "Email": "diana@amazon.org", 
            "Sex": "Female", 
            "Sector": "Others", 
            "Indigenous People": "Yes", 
            "Other Sector": "Solo Parent", 
            "Feedback": "Learned a lot."
        },
        // Duplicate row in Evaluation
        { 
            "Name": "Bruce Wayne", 
            "Email": "bruce@wayne.com", 
            "Sex": "Male", 
            "Sector": "Others", 
            "PWD": "Yes", 
            "Feedback": "Double submission feedback"
        },
        // Evaluation only
        { 
            "Name": "Clark Kent", 
            "Email": "clark@kent.com", 
            "Sex": "Male", 
            "Sector": "LGU", 
            "Out of School Youth": "Yes", 
            "Feedback": "Awesome job!",
            "Course Attended": "Digital Literacy Workshop",
            "Age": "22",
            "Mobile Number": "09223456789",
            "Region": "Region XII",
            "Congressional District": "1st District",
            "City/Municipality": "General Santos",
            "Agency/Org": "LGU",
            "Position Designation": "Youth Leader",
            "Created At": "2026-05-22"
        }
    ];
    
    // Load into state
    state.attendanceData = mockAttendance;
    state.evaluationData = mockEvaluation;
    
    // Visual labels
    document.getElementById('clean-attendance-filename').textContent = "demo_attendance_raw.csv";
    document.getElementById('clean-attendance-badge').classList.remove('hidden');
    document.getElementById('clean-evaluation-filename').textContent = "demo_evaluation_raw.csv";
    document.getElementById('clean-evaluation-badge').classList.remove('hidden');
    
    setTimeout(() => {
        processDataCleaning();
        btn.disabled = false;
        btn.innerHTML = originalText;
        lucide.createIcons({ node: btn });
    }, 400);
}
