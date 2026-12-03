const SVG_NS = 'http://www.w3.org/2000/svg';
const BOARD_SPACE = 1000;

let activeSession = {
    gridSize: 9,
    photoDataUrl: null,
    coins: 250
};

let puzzlePieces = [];
let placedPieceIds = new Set();
let squarePhotoCanvas = null;
let dragState = null;

let onReturnToMyPhotoCallback = null;
let gameplayEventsBound = false;

/**
 * Generates an exact 80-piece multi-shape tessellation inside a 1000x1000 square.
 * The 1000x1000 square is partitioned into 4x4 macro-blocks (250x250 each),
 * and each macro-block is subdivided into 5 sharp-cornered shapes (16 * 5 = 80 pieces)
 * across triangles, squares, rectangles, rhombuses, kites, hexagons, and octagons.
 */
function build80MultiShapeTessellation() {
    const pieces = [];
    const cols = 4;
    const rows = 4;
    const cellW = BOARD_SPACE / cols; // 250
    const cellH = BOARD_SPACE / rows; // 250

    // Three distinct 5-piece multi-shape block patterns (all sum cleanly to a 250x250 square)
    // Pattern A: Octagon + 4 corner triangles (5 pieces)
    const patternOctagon = [
        { shape: 'octagon', pts: [[70, 0], [180, 0], [250, 70], [250, 180], [180, 250], [70, 250], [0, 180], [0, 70]] },
        { shape: 'triangle', pts: [[0, 0], [70, 0], [0, 70]] },
        { shape: 'triangle', pts: [[180, 0], [250, 0], [250, 70]] },
        { shape: 'triangle', pts: [[250, 180], [250, 250], [180, 250]] },
        { shape: 'triangle', pts: [[0, 180], [70, 250], [0, 250]] }
    ];

    // Pattern B: Hexagon + Kite + Rhombus + Square + Rectangle (5 pieces)
    const patternMixed = [
        // Hexagon on the upper-left
        { shape: 'hexagon', pts: [[0, 45], [55, 0], [125, 0], [155, 65], [125, 130], [35, 130]] },
        // Kite on the upper-right
        { shape: 'kite', pts: [[125, 0], [250, 0], [250, 130], [155, 65]] },
        // Triangle top-left corner filler
        { shape: 'triangle', pts: [[0, 0], [55, 0], [0, 45]] },
        // Rhombus / Parallelogram bottom-left
        { shape: 'rhombus', pts: [[0, 45], [35, 130], [125, 130], [95, 250], [0, 250]] },
        // Rectangle bottom-right (split cleanly with square & rectangle below)
        { shape: 'rectangle', pts: [[125, 130], [250, 130], [250, 250], [95, 250]] }
    ];

    // Pattern C: Square + Rectangle + Rhombus + Kite + Triangle (5 pieces)
    const patternGeometric = [
        // Square (top-left 120x120)
        { shape: 'square', pts: [[0, 0], [120, 0], [120, 120], [0, 120]] },
        // Rectangle (top-right 130x120)
        { shape: 'rectangle', pts: [[120, 0], [250, 0], [250, 120], [120, 120]] },
        // Kite (bottom-left)
        { shape: 'kite', pts: [[0, 120], [120, 120], [140, 250], [0, 250]] },
        // Rhombus (center-bottom)
        { shape: 'rhombus', pts: [[120, 120], [210, 120], [230, 250], [140, 250]] },
        // Triangle (bottom-right)
        { shape: 'triangle', pts: [[210, 120], [250, 120], [250, 250], [230, 250]] }
    ];

    // Pattern D: Central Kite + 2 Triangles + Square + Rectangle (5 pieces)
    const patternKite = [
        { shape: 'kite', pts: [[125, 0], [215, 95], [125, 170], [35, 95]] },
        { shape: 'triangle', pts: [[0, 0], [125, 0], [35, 95], [0, 95]] },
        { shape: 'triangle', pts: [[125, 0], [250, 0], [250, 95], [215, 95]] },
        { shape: 'square', pts: [[0, 95], [35, 95], [125, 170], [125, 250], [0, 250]] },
        { shape: 'rectangle', pts: [[215, 95], [250, 95], [250, 250], [125, 250], [125, 170]] }
    ];

    const patterns = [patternOctagon, patternMixed, patternGeometric, patternKite];

    let pieceIndex = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const ox = c * cellW;
            const oy = r * cellH;
            const pat = patterns[(r * cols + c) % patterns.length];

            pat.forEach((item) => {
                const worldPts = item.pts.map(([px, py]) => [ox + px, oy + py]);
                let minX = Infinity;
                let minY = Infinity;
                let maxX = -Infinity;
                let maxY = -Infinity;

                worldPts.forEach(([x, y]) => {
                    if (x < minX) minX = x;
                    if (y < minY) minY = y;
                    if (x > maxX) maxX = x;
                    if (y > maxY) maxY = y;
                });

                const cx = worldPts.reduce((acc, p) => acc + p[0], 0) / worldPts.length;
                const cy = worldPts.reduce((acc, p) => acc + p[1], 0) / worldPts.length;

                pieces.push({
                    id: pieceIndex++,
                    shape: item.shape,
                    points: worldPts,
                    pointsAttr: worldPts.map(([x, y]) => `${x},${y}`).join(' '),
                    bbox: {
                        minX,
                        minY,
                        width: maxX - minX,
                        height: maxY - minY
                    },
                    centroid: { x: cx, y: cy }
                });
            });
        }
    }

    return pieces;
}

function updateGameplayCoinDisplay() {
    const coinEl = document.getElementById('gpCoinValue');
    if (coinEl) {
        coinEl.textContent = activeSession.coins.toLocaleString();
    }
}

function updateMilestoneProgress() {
    const total = puzzlePieces.length || 80;
    const placedCount = placedPieceIds.size;
    const ratio = Math.min(1, placedCount / total);

    const activeLine = document.getElementById('gpTrackLineActive');
    if (activeLine) {
        // Track spans across 6 milestone columns (~83.3% max width)
        activeLine.style.width = `${(ratio * 83.3).toFixed(1)}%`;
    }

    const thresholds = [0.2, 0.4, 0.6, 0.8, 1.0];
    document.querySelectorAll('.gp-node[data-milestone]').forEach((node) => {
        const idx = Number(node.dataset.milestone) - 1;
        const reached = ratio >= (thresholds[idx] ?? 1);
        node.classList.toggle('completed', reached);
        if (reached && node.children.length === 0) {
            node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="5 13 10 18 19 6"/></svg>`;
        } else if (!reached) {
            node.replaceChildren();
        }
    });
}

function prepareSquarePhotoCanvas(img) {
    const canvas = document.createElement('canvas');
    canvas.width = BOARD_SPACE;
    canvas.height = BOARD_SPACE;
    const ctx = canvas.getContext('2d');

    const sourceSide = Math.min(img.naturalWidth, img.naturalHeight);
    const offsetX = (img.naturalWidth - sourceSide) / 2;
    const offsetY = (img.naturalHeight - sourceSide) / 2;

    ctx.drawImage(
        img,
        offsetX,
        offsetY,
        sourceSide,
        sourceSide,
        0,
        0,
        BOARD_SPACE,
        BOARD_SPACE
    );

    return canvas;
}

function createShardDataUrl(piece, sourceCanvas) {
    const { minX, minY, width, height } = piece.bbox;
    const pad = 4;
    const outW = Math.max(16, Math.ceil(width + pad * 2));
    const outH = Math.max(16, Math.ceil(height + pad * 2));

    const shardCanvas = document.createElement('canvas');
    shardCanvas.width = outW;
    shardCanvas.height = outH;
    const ctx = shardCanvas.getContext('2d');

    ctx.save();
    ctx.beginPath();
    piece.points.forEach(([x, y], idx) => {
        const lx = x - minX + pad;
        const ly = y - minY + pad;
        if (idx === 0) {
            ctx.moveTo(lx, ly);
        } else {
            ctx.lineTo(lx, ly);
        }
    });
    ctx.closePath();
    ctx.clip();

    ctx.drawImage(
        sourceCanvas,
        minX - pad,
        minY - pad,
        outW,
        outH,
        0,
        0,
        outW,
        outH
    );

    // Subtle crisp glass-edge highlight along polygon border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    return shardCanvas.toDataURL('image/png');
}

function renderEmptyMultiShapeBoard() {
    const defsEl = document.getElementById('gpBoardDefs');
    const slotsLayer = document.getElementById('gpBoardSlotsLayer');
    const placedLayer = document.getElementById('gpBoardPlacedLayer');

    if (!defsEl || !slotsLayer || !placedLayer) return;

    defsEl.replaceChildren();
    slotsLayer.replaceChildren();
    placedLayer.replaceChildren();

    puzzlePieces.forEach((piece) => {
        // ClipPath for placed photo piece on the board
        const clipPath = document.createElementNS(SVG_NS, 'clipPath');
        clipPath.setAttribute('id', `gp-clip-${piece.id}`);
        const clipPoly = document.createElementNS(SVG_NS, 'polygon');
        clipPoly.setAttribute('points', piece.pointsAttr);
        clipPath.appendChild(clipPoly);
        defsEl.appendChild(clipPath);

        // Empty shaped slot on the board
        const slotPoly = document.createElementNS(SVG_NS, 'polygon');
        slotPoly.setAttribute('points', piece.pointsAttr);
        slotPoly.setAttribute('class', 'gp-slot-poly');
        slotPoly.dataset.pieceId = String(piece.id);
        slotPoly.dataset.shape = piece.shape;
        slotsLayer.appendChild(slotPoly);
    });
}

function placePieceOnBoard(piece) {
    if (placedPieceIds.has(piece.id)) return;
    placedPieceIds.add(piece.id);

    const placedLayer = document.getElementById('gpBoardPlacedLayer');
    const slotsLayer = document.getElementById('gpBoardSlotsLayer');
    if (!placedLayer || !squarePhotoCanvas) return;

    const svgImage = document.createElementNS(SVG_NS, 'image');
    svgImage.setAttribute('href', squarePhotoCanvas.toDataURL('image/png'));
    svgImage.setAttribute('x', '0');
    svgImage.setAttribute('y', '0');
    svgImage.setAttribute('width', String(BOARD_SPACE));
    svgImage.setAttribute('height', String(BOARD_SPACE));
    svgImage.setAttribute('clip-path', `url(#gp-clip-${piece.id})`);
    svgImage.dataset.pieceId = String(piece.id);
    placedLayer.appendChild(svgImage);

    if (slotsLayer) {
        const slotEl = slotsLayer.querySelector(`.gp-slot-poly[data-piece-id="${piece.id}"]`);
        if (slotEl) {
            slotEl.classList.remove('is-hovered');
            slotEl.classList.add('is-filled');
        }
    }

    const trayItem = document.querySelector(`.gp-piece-fragment[data-piece-id="${piece.id}"]`);
    if (trayItem) {
        trayItem.remove();
    }

    updateMilestoneProgress();
}

function shuffleArray(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function clearHoveredSlots() {
    document.querySelectorAll('.gp-slot-poly.is-hovered').forEach((el) => {
        el.classList.remove('is-hovered');
    });
}

function getBoardPointFromClient(clientX, clientY) {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return null;
    const rect = boardFrame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const bx = ((clientX - rect.left) / rect.width) * BOARD_SPACE;
    const by = ((clientY - rect.top) / rect.height) * BOARD_SPACE;
    return { x: bx, y: by, inside: clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom };
}

function isPointInPolygon(x, y, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0];
        const yi = polygon[i][1];
        const xj = polygon[j][0];
        const yj = polygon[j][1];
        const intersect = ((yi > y) !== (yj > y)) &&
            (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-7) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function startPieceDrag(event, piece, pieceEl, shardDataUrl) {
    if (dragState || placedPieceIds.has(piece.id)) return;
    event.preventDefault();

    const boardFrame = document.getElementById('gpBoardFrame');
    const boardPx = boardFrame ? boardFrame.getBoundingClientRect().width : 340;
    const scale = boardPx / BOARD_SPACE;

    const ghostW = Math.max(36, piece.bbox.width * scale);
    const ghostH = Math.max(36, piece.bbox.height * scale);

    const ghostEl = document.createElement('div');
    ghostEl.className = 'gp-drag-ghost';
    ghostEl.style.width = `${ghostW}px`;
    ghostEl.style.height = `${ghostH}px`;
    ghostEl.style.left = `${event.clientX}px`;
    ghostEl.style.top = `${event.clientY}px`;

    const ghostImg = document.createElement('img');
    ghostImg.src = shardDataUrl;
    ghostImg.alt = piece.shape;
    ghostEl.appendChild(ghostImg);
    document.body.appendChild(ghostEl);

    pieceEl.classList.add('is-dragging');

    dragState = {
        pointerId: event.pointerId,
        piece,
        pieceEl,
        ghostEl
    };
}

function handleGlobalPointerMove(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;

    dragState.ghostEl.style.left = `${event.clientX}px`;
    dragState.ghostEl.style.top = `${event.clientY}px`;

    clearHoveredSlots();
    const boardPt = getBoardPointFromClient(event.clientX, event.clientY);
    if (boardPt && boardPt.inside) {
        const targetPiece = puzzlePieces.find(
            (p) => !placedPieceIds.has(p.id) && isPointInPolygon(boardPt.x, boardPt.y, p.points)
        );
        if (targetPiece) {
            const slotEl = document.querySelector(`.gp-slot-poly[data-piece-id="${targetPiece.id}"]`);
            if (slotEl) slotEl.classList.add('is-hovered');
        }
    }
}

function handleGlobalPointerUp(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;

    const { piece, pieceEl, ghostEl } = dragState;
    dragState = null;

    clearHoveredSlots();
    ghostEl.remove();

    const boardPt = getBoardPointFromClient(event.clientX, event.clientY);
    let placedCorrectly = false;

    if (boardPt && boardPt.inside) {
        const dist = Math.hypot(boardPt.x - piece.centroid.x, boardPt.y - piece.centroid.y);
        const insideTargetPolygon = isPointInPolygon(boardPt.x, boardPt.y, piece.points);
        if (insideTargetPolygon || dist <= 55) {
            placedCorrectly = true;
        }
    }

    if (placedCorrectly) {
        placePieceOnBoard(piece);
    } else {
        // Return piece cleanly to its spot in the bottom tray
        pieceEl.classList.remove('is-dragging');
    }
}

function populateMultiShapeFragmentsIntoTray(photoDataUrl) {
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    if (!trayContainer) return;

    trayContainer.replaceChildren();
    placedPieceIds.clear();
    updateMilestoneProgress();

    puzzlePieces = build80MultiShapeTessellation();
    renderEmptyMultiShapeBoard();

    const img = new Image();
    img.onload = function () {
        squarePhotoCanvas = prepareSquarePhotoCanvas(img);

        const shuffledPieces = shuffleArray(puzzlePieces);
        shuffledPieces.forEach((piece) => {
            const shardDataUrl = createShardDataUrl(piece, squarePhotoCanvas);

            const pieceEl = document.createElement('div');
            pieceEl.className = 'gp-piece-fragment';
            pieceEl.dataset.pieceId = String(piece.id);
            pieceEl.dataset.shape = piece.shape;
            pieceEl.title = piece.shape;

            const shardImg = document.createElement('img');
            shardImg.src = shardDataUrl;
            shardImg.alt = `${piece.shape} piece`;
            pieceEl.appendChild(shardImg);

            pieceEl.addEventListener('pointerdown', (e) => {
                startPieceDrag(e, piece, pieceEl, shardDataUrl);
            });

            trayContainer.appendChild(pieceEl);
        });
    };
    img.src = photoDataUrl;
}

function bindGameplayEvents() {
    if (gameplayEventsBound) return;
    gameplayEventsBound = true;

    const homeBtn = document.getElementById('gpHomeBtn');
    if (homeBtn) {
        homeBtn.addEventListener('click', () => {
            closeGameplayToMyPhoto();
        });
    }

    window.addEventListener('pointermove', handleGlobalPointerMove, { passive: false });
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);
}

export function setGameplayReturnHandler(handler) {
    onReturnToMyPhotoCallback = handler;
}

export function syncAndOpenGameplay(sessionData) {
    activeSession = {
        gridSize: sessionData.gridSize || 9,
        photoDataUrl: sessionData.photoDataUrl,
        coins: typeof sessionData.coins === 'number' ? sessionData.coins : activeSession.coins
    };

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (!gameplayContainer) return;

    bindGameplayEvents();
    updateGameplayCoinDisplay();

    if (activeSession.photoDataUrl) {
        populateMultiShapeFragmentsIntoTray(activeSession.photoDataUrl);
    }

    if (myPhotoUi) {
        myPhotoUi.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    gameplayContainer.classList.add('active');
}

export function closeGameplayToMyPhoto() {
    if (dragState) {
        dragState.ghostEl.remove();
        dragState.pieceEl.classList.remove('is-dragging');
        dragState = null;
    }
    clearHoveredSlots();

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (gameplayContainer) {
        gameplayContainer.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    if (myPhotoUi) {
        myPhotoUi.classList.add('active');
    }

    if (typeof onReturnToMyPhotoCallback === 'function') {
        onReturnToMyPhotoCallback();
    }
}
