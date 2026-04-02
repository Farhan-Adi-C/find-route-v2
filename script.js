let wrapper = document.getElementById("map-wrapper")
let container = document.getElementById("zoom-container")
let svg = document.getElementById("indonesia-map")
let paths = svg.querySelectorAll("path"); // querySelectorAll menghasilkan list
let overlaySvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
overlaySvg.style.cssText = `
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;

`
overlaySvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
container.append(overlaySvg);

paths.forEach(path => {
    // Saat mouse masuk
    path.addEventListener("mousemove", () => {
        path.style.fill = "red";
    });

    // Saat mouse keluar, kembalikan ke warna semula
    path.addEventListener("mouseleave", () => {
        path.style.fill = ""; // Mengikuti warna default CSS atau atribut fill
    });
});

let start = {x: 0, y: 0}
let scale = 1;
let pointX = 0, pointY = 0;
let MAX_SCALE = 5, MIN_SCALE = 1;
let limitMovement = 5;
let isPanning = false;
let points = []
let nextId = 1;
let connectSourceId = null;
let tempConnectionData = null;
let pendingCoord = null;
let selectedLine = null;
let clickStartX = 0;
let clickStartY = 0;

let TRANSPORT_MODES = {
    train: { color: "#33E339", speed: 120, cost: 500, label: "Train"},
    bus: { color: "#A83BE8", speed: 80, cost: 100, label: "Bus"},
    airplane: { color: "#000000", speed: 800, cost: 1000, label: "Airplane"},
}

let LINE_OFFSETS = {train: 0, bus: -3, airplane: 3};
let LABEL_OFFSETS = {train: -12, bus: 10, airplane: -24}; 
function updateContainer() {
    container.style.transform = `translate(${pointX}px, ${pointY}px) scale(${scale})`
}

function clampPan() {
    let wrapperW = wrapper.clientWidth, wrapperH = wrapper.clientHeight;
    let containerW = container.scrollWidth, containerH = container.scrollHeight;
    pointX = Math.min(0, Math.max(wrapperW - containerW * scale, pointX))
    pointY = Math.min(0, Math.max(wrapperH - containerH * scale, pointY))
}

function zoomAt(x, y, zoomFactor) {
    let newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * zoomFactor))
    let xs = (x - pointX) / scale;
    let ys = (y - pointY) / scale;
    pointX = x - xs * newScale;
    pointY = y - ys * newScale;
    scale = newScale;
    clampPan()
    updateContainer()
}

wrapper.addEventListener("wheel", (e) => {
    if(!e.ctrlKey) return;
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? .9 : 1.1);
})

window.addEventListener("wheel", (e) => { if(e.ctrlKey) e.preventDefault() }, {passive: false});


document.addEventListener("keydown", (e) => {
    if(!e.ctrlKey) return;
    if(e.key == "+" || e.key == "=") {
        e.preventDefault();
        zoomAt(wrapper.clientWidth / 2, wrapper.clientHeight / 2, 1.1);
    }
    if(e.key == "-") {
        e.preventDefault();
        zoomAt(wrapper.clientWidth / 2, wrapper.clientHeight / 2, .9);
    }
})

wrapper.addEventListener("mousedown", (e) => {
    isPanning = true;
    clickStartX = e.clientX;
    clickStartY = e.clientY;
    start = {x: e.clientX - pointX, y: e.clientY - pointY};

})

wrapper.addEventListener("mousemove", (e) => {
    if(!isPanning) return;

    pointX = e.clientX - start.x;
    pointY = e.clientY - start.y;
    clampPan();
    updateContainer();
})

wrapper.addEventListener("mouseup", (e) => {
    isPanning = false;
})

container.addEventListener("dblclick", (e) => {
    e.preventDefault()
    showModalKota((e.clientX - pointX) / scale, (e.clientY - pointY) / scale);

})

window.addEventListener("dblclick", (e) => { e.preventDefault(); })

document.body.insertAdjacentHTML("beforeend", `
    <div id="modal-kota" style="display: none; position: fixed; inset: 0; background-color:rgba(0, 0, 0, .4);z-index: 999; align-items: center; justify-content: center; ">
        <div style="width: 300px; height: auto; background-color: white; border-radius: 10px; box-shadow: 0 5px 5px  rgba(0, 0, 0, .2); padding: 10px;">
            <div style="display: flex; justify-content: end;">
                <button id="close-kota" style="text-align: center; background-color: red; color: white; border-radius: 50%; width: 30px; height: 30px; ">X</button>
            </div>

            <h3>Input Nama Kota</h3>
            <input id="input-kota" type="text" style="width: 95%; height: 30px; border-radius: 30px; border: 1px solid rgb(4, 4, 80); margin-bottom: 20px; padding: 5px; font-size: 15px;">

            <button id="submit-kota" style="width: 100%; text-align: center; background-color: rgb(82, 138, 223); color: white; padding: 5px;">Submit</button>
        </div>
    </div>
`)

document.body.insertAdjacentHTML("beforeend", `
    <div id="modal-connection" style="display: none; position: fixed; inset: 0; background-color: rgba(0, 0, 0, .4); z-index: 100; align-items: center; justify-content: center; ">
        <div style="background-color: white; width: 300px; height: auto; border-radius: 10px; box-shadow: 0 0 10px ; padding: 10px;">
            <div style="display: flex; justify-content: end;">
                <button id="close-connection" style="width: 25px; height: 25px; text-align: center; color: white; background-color: red; border-radius: 50%;">X</button>
            </div>
            <h3>Input Jarak dan Metode Transportasi</h3>

            <div style="display: flex; flex-direction: column;">
                <label for="distance">Jarak</label>
                <input id="distance" style="height: 30px; border-radius: 10px;" type="number">
            </div>
            <div style="display: flex; flex-direction: column;">
                <label for="method">Metode</label>
                <select style="height: 30px; border-radius: 10px;" name="method"  id="method">
                    <option  value="train">Train => Speed: 120km/h | Cost: Rp500/km</option>
                    <option  value="bus">Bus => Speed: 80km/h | Cost: Rp100/km</option>
                    <option  value="airplane">Airplane => Speed: 800km/h | Cost: Rp100/km</option>
                </select>
            </div>

            <button id="submit-connection" style="height: 30px; background-color: rgb(72, 119, 221); color: white; width: 100%; border-radius: 10px; margin-top: 10px;">Submit</button>


        </div>
    </div>
    `)

let modalKota = document.getElementById("modal-kota");
let buttonCloseKota = document.getElementById("close-kota");
let buttonSubmitKota = document.getElementById("submit-kota");
let inputKota = document.getElementById("input-kota");

let modalConnection = document.getElementById("modal-connection");
let inputDistance = document.getElementById("distance");
let inputMethod = document.getElementById("method")
let buttonCloseConnection = document.getElementById("close-connection");
let buttonSubmitConnection = document.getElementById("submit-connection")

buttonCloseConnection.onclick = () => {
    closeConnection();
}

buttonCloseKota.onclick = () => {
    closeKota()
}

function closeKota() {
    modalKota.style.display = "none";
    inputKota.value = "";
    pendingCoord = null;
}

function showModalKota(x, y) {
    pendingCoord = {x, y}
    modalKota.style.display = "flex";
    inputKota.value = ""
    setTimeout(() => {
        inputKota.focus()
    }, 50);

}

buttonSubmitKota.onclick = () => {
    if(!inputKota.value || inputKota.value == "") {
        inputKota.focus();
        return;
    }
    addMarker(pendingCoord.x, pendingCoord.y, inputKota.value.trim());
    saveToStorage();
    closeKota();
}

function addMarker(x, y, name, forceId = null) {
    const id = Number(forceId ?? nextId++);

    let el = document.createElement("div");
    el.className = "marker-el";
    el.dataset.id = id;

    el.style.cssText = `
    position: absolute;
    left: ${x}px;
    top: ${y}px;
    transform: translate(-50%, -100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    z-index: 10;
    `;

    el.innerHTML = `
        <div id="marker-${id}" style="background-color: #f1f1f1; color: black; padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 600; font-family: sans-serif; display: flex; align-items: center; gap: 6px; white-space: nowrap; box-shadow: 0 2px 8px rgba(0, 0, 0, .3); ">
        <span>${name}</span>
        <div style="width: 1px; height: 15px; background-color: black;"></div>
        <button class="btn-connect" style="border: none;">🔗</button>
        <div style="width: 1px; height: 15px; background-color: black;"></div>
        <button class="btn-delete" style="border: none; background-color: red; color: white; border-radius: 50%; width: 20px; height: 20px">X</button>
    </div>
    <img src="./location3.png" style="width: 28px; height: auto; pointer-events: none;" alt="">
    `;

    const point = {id, x, y, name, el, connections: []};
    points.push(point);
    container.append(el);

    el.querySelector(".btn-delete").addEventListener("click", (e) => {
        deleteMarker(id);
    });

    el.querySelector(".btn-connect").addEventListener("click", (e) => {
        if(connectSourceId !== null && connectSourceId !== id) finishConnect(id);
        else{
            startConnect(id)
        }
   
        
    })

    el.querySelector(`#marker-${id}`).addEventListener("dblclick", (e) => {
        e.stopPropagation()
    })

    return point;

}

function finishConnect(targetId) {
    console.log(targetId);
    
    let source = points.find(p => p.id == connectSourceId);
    let target = points.find(p => p.id == targetId);
    if(!source || !target || source.id == target.id) {cancelConnect(); return;}

    inputDistance.value = "";
    modalConnection.style.display = "flex";
    tempConnectionData = {source, target};
    cancelConnect();
}



function startConnect(sourceId) {
    if(connectSourceId == sourceId) {cancelConnect(); return;}
    cancelConnect();

    connectSourceId = sourceId;
   
    
    points.find(p => p.id == sourceId).el.style.filter = "drop-shadow(0 0 8px #a855f7)";
}

function cancelConnect() {
    if(connectSourceId !== null) {
        let src = points.find(p => p.id == connectSourceId);
        if(src)  src.el.style.filter = "";
        connectSourceId = null;
    }
}

function deleteMarker(id) {
    
    let index = points.findIndex(p => p.id == id );
    if(index == -1) return;

    
    

    points.forEach(p => {p.connections.filter(c => c !== id)})

     overlaySvg.querySelectorAll("line").forEach(s => {
        if(s.dataset.connect.split("-").includes(String(id)) ) s.remove();
        
     });

     overlaySvg.querySelectorAll("text").forEach(t => {
        if(t.dataset.connect.split("-").includes(String(id))) t.remove();
     })

    points[index].el.remove();
    points.splice(index, 1);
    saveToStorage();
}

function closeConnection() {
    inputDistance.value = "";
    inputMethod.value = "train";
    modalConnection.style.display = "none";
    connectSourceId = null;
    tempConnectionData = null;
    cancelConnect();
}

buttonSubmitConnection.addEventListener("click", () => {
    let distance = parseFloat(inputDistance.value);
    let method = inputMethod.value;
    if(!distance || distance <= 0) {alert("masukan jarak yang valid"); return;}

    const {source, target} = tempConnectionData;
    let mode = TRANSPORT_MODES[method];

    if(source.connections.find(c => c.to == target.id && c.mode == method)) {
        alert(`Koneksi ${mode.label} antara kota ini sudah ada!`);
        return;
    }

    let conn = {to: target.id, distance, mode: method, color: mode.color, speed: mode.speed, cost: mode.cost};
    source.connections.push(conn);
    target.connections.push({...conn, to: source.id})
    drawLine(source, target, method, distance);
    saveToStorage()
    closeConnection();
    console.log(points);
    
})

function drawLine(source, target, method, distance) {
    // const mode = TRANSPORT_MODES[method];
    // const connectKey = `${source.id}-${target.id}`;

    // let dx = target.x - source.x;
    // let dy = target.y - source.y;
    // let len = Math.sqrt(dx * dx + dy * dy);

    // let px = -dy / len;
    // let py = dx / len;

    // let lineOff = LINE_OFFSETS[method] || 0;
    // let x1 = source.x + px * lineOff;
    // let y1 = source.y + py * lineOff;
    // let x2 = target.x + px * lineOff;
    // let y2 = target.y + py * lineOff;

    // let line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    // line.setAttribute("x1", x1); line.setAttribute("y1", y1);
    // line.setAttribute("x2", x2); line.setAttribute("y2", y2);
    // line.setAttribute("stroke", mode.color);
    // line.setAttribute("stroke-width", "2.5");
    // line.setAttribute("stroke-linecap", "round");
    // line.style.cursor = "pointer";
    // line.style.pointerEvents = "stroke";
    // line.dataset.connect = connectKey;
    // line.dataset.mode = mode;
    
    // overlaySvg.append(line);

    let mode = TRANSPORT_MODES[method];
    let connectKey = `${source.id}-${target.id}`;


    let jarakX = source.x - target.x;
    let jarakY = source.y - target.y;

    let jarak = Math.sqrt(jarakX * jarakX + jarakY * jarakY);

    let geserX = -jarakY / jarak;
    let geserY = jarakX / jarak;

    let lineOff = LINE_OFFSETS[method] || 0;
    let x1 = source.x + geserX * lineOff;
    let y1 = source.y + geserY * lineOff;
    let x2 = target.x + geserX * lineOff;
    let y2 = target.y + geserY * lineOff;
    let line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    
    line.setAttribute("x1", x1); line.setAttribute("y1", y1);
    line.setAttribute("x2", x2); line.setAttribute("y2", y2);
    line.setAttribute("stroke", mode.color);
    line.setAttribute("stroke-width", "2.5");

    line.dataset.connect = connectKey;
    overlaySvg.append(line);

   // Hapus seluruh bagian text & textPath lama, ganti dengan ini:
let mx = (x1 + x2) / 2;
let my = (y1 + y2) / 2;

let text = document.createElementNS("http://www.w3.org/2000/svg", "text");
text.setAttribute("x", mx);
text.setAttribute("y", my - 8); // sedikit di atas garis
text.setAttribute("fill", mode.color);
text.setAttribute("font-size", "11px");
text.setAttribute("font-weight", "bold");
text.setAttribute("text-anchor", "middle");
text.setAttribute("dominant-baseline", "middle");
text.setAttribute("style", "paint-order:stroke; stroke:white; stroke-width:3px; pointer-events:none;");
text.textContent = `${distance} km`;
text.dataset.connect = connectKey;
overlaySvg.append(text);
    
    

}

function saveToStorage() {
    localStorage.setItem("map-points", JSON.stringify(
        points.map(p => ({id: p.id, x: p.x, y: p.y, name: p.name, connections: p.connections }))
    ));

}

function loadFormStorage() {
    let data = JSON.parse(localStorage.getItem("map-points")) || [];
    if(!data || data.length <= 0) return;
   
    points = [];

    nextId = Math.max(...data.map(p => Number(p.id) ?? 1)) + 1;
    
    data.forEach(d => {
        const pt = addMarker(d.x, d.y, d.name, d.id);

        pt.connections = d.connections ?? [];
    })

    const drawn = new Set();
    data.forEach(d => {
        d.connections.forEach(conn => {
            const pairKey = [d.id, conn.to].sort().join("-") + conn.mode;
            if(!drawn.has(pairKey)) {
                const src = points.find(pt => Number(pt.id) == Number(d.id));
                const tgt = points.find(pt => Number(pt.id) == Number(conn.to))
                if(src && tgt) {
                    drawLine(src, tgt,conn.mode, conn.distance);
                    drawn.add(pairKey);
                }
            }
        })  
    })
}

function setupSvg() {
    let W = container.scrollWidth;
    let H = container.scrollHeight;
    svg.setAttribute("width", W); 
    svg.setAttribute("height", H);
    svg.style.position = "absolute";
    svg.style.top = "0";
    svg.style.left = "0"
    svg.style.width = W + "px"
    svg.style.height = H + "px"
    svg.removeAttribute("viewBox");
}


loadFormStorage()
console.log(points);
