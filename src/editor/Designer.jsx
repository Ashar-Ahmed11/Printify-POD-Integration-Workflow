import React, { useEffect, useRef, useState, useMemo, useCallback, useContext } from 'react';
import { useLocation } from 'react-router-dom/cjs/react-router-dom.min';
import { fabric } from 'fabric';
import './Designer.css';
import AppContext from '../components/context/appContext';

const COLORS = ['#b89f95', '#ececec', '#2e2c2b', '#a79b91', '#b53a3a', '#20314f', '#bfc5cc'];

const Designer = () => {
  const { api } = useContext(AppContext);
  const location = useLocation();
  const qs = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const blueprintId = qs.get('blueprint');
  const providerId = qs.get('provider');
  const canvasRef = useRef(null);
  const fabricRef = useRef(null);
  const printAreaRef = useRef(null);
  const garmentRef = useRef(null);
  const [layers, setLayers] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [baseColor, setBaseColor] = useState(COLORS[1]);
  const [colorOptions, setColorOptions] = useState([]);
  const [selectedColorId, setSelectedColorId] = useState(null);
  const [sizeOptions, setSizeOptions] = useState([]);
  const [selectedSize, setSelectedSize] = useState(null);
  const [variants, setVariants] = useState([]);
  const [chosenProviderId, setChosenProviderId] = useState(providerId || null);
  const [printAreaRatio, setPrintAreaRatio] = useState(null); // { widthRatio, heightRatio, xRatio?, yRatio? }
  const [uploading, setUploading] = useState(false);
  const SVG_SRC = useMemo(() => (
    `<svg width="2000px" height="2000px" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" fill="#ffffff" stroke="#000000" stroke-width="0.32">
      <path d="M44 12.09c3.92 1.62 12 12 12 12l-8 8-4-4v24H20v-24l-4 4-8-8s8.08-10.38 12-12c.92-.39 4 0 4 0 0 4 4 8 8 8s8-4 8-8c0 0 3.08-.39 4 0z"></path>
    </svg>`
  ), []);

  const debounce = (fn, ms) => {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  };
  const logSnapshot = () => {
    const c = fabricRef.current; if (!c) return;
    const dataUrl = c.toDataURL({ format: 'png' });
    console.log('canvas:dataurl', dataUrl);
  };
  const logSnapshotDebounced = useMemo(() => debounce(logSnapshot, 250), []);

  useEffect(() => {
    const canvas = new fabric.Canvas('editor-canvas', { selection: true, preserveObjectStacking: true });
    fabricRef.current = canvas;
    const width = 820; const height = 600;
    canvas.setWidth(width); canvas.setHeight(height);

    // Load garment from inline SVG and colorize
    fabric.loadSVGFromString(SVG_SRC, (objects, options) => {
      const svg = fabric.util.groupSVGElements(objects, options);
      svg.set({ selectable: false, evented: false, originX: 'center', originY: 'center' });
      // scale down to fit nicely
      const targetW = width - 320;
      const scale = targetW / svg.width;
      svg.scale(scale);
      // initial color
      const colorize = (node, color) => {
        if (!node) return;
        if ('fill' in node) node.set({ fill: color });
        const list = node._objects || [];
        list.forEach(o => { if ('fill' in o) o.set({ fill: color }); });
      };
      colorize(svg, baseColor);
      canvas.add(svg); svg.center();
      garmentRef.current = svg;

      // Add dashed print area overlay (hidden until a variant is selected)
      const areaW = svg.getScaledWidth() * 0.38;
      const areaH = svg.getScaledHeight() * 0.45;
      const area = new fabric.Rect({
        width: areaW,
        height: areaH,
        rx: 2,
        ry: 2,
        stroke: '#6c63ff',
        strokeDashArray: [6, 6],
        fill: 'rgba(0,0,0,0.02)',
        selectable: false,
        evented: false,
        originX: 'center',
        originY: 'center',
        visible: false
      });
      printAreaRef.current = area; canvas.add(area); area.center();
      canvas.sendToBack(svg);
      logSnapshotDebounced();
    });

    const sync = () => {
      const objs = canvas.getObjects().filter(o => o.selectable);
      setLayers(objs.map((o, i) => ({ id: o.__uid || i, name: o.type === 'i-text' ? 'Text' : 'Image', ref: o })));
      setActiveId(canvas.getActiveObject()?.__uid || null);
    };
    canvas.on('object:added', sync);
    canvas.on('object:removed', sync);
    canvas.on('selection:created', sync);
    canvas.on('selection:updated', sync);
    canvas.on('selection:cleared', () => setActiveId(null));

    const onChange = () => logSnapshotDebounced();
    canvas.on('object:added', onChange);
    canvas.on('object:modified', onChange);
    canvas.on('object:removed', onChange);
    canvas.on('text:changed', onChange);
    canvas.on('mouse:up', onChange);
    return () => canvas.dispose();
  }, [SVG_SRC]);


  // Load provider colors/sizes
  useEffect(() => {
    if (!blueprintId) return;
    const controller = new AbortController();
    (async () => {
      try {
        const data = await api.getPrintProviders(blueprintId);
        const providers = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
        if (!providers.length) return;
        const targetId = providerId ? String(providerId) : String(providers[0]?.id);
        setChosenProviderId(targetId);
        const provider = providers.find(p => String(p.id) === targetId) || providers[0];
        const opts = Array.isArray(provider?.options) ? provider.options : [];
        const colorOpt = opts.find(o => (o?.type || '').toLowerCase() === 'color');
        const sizeOpt = opts.find(o => (o?.type || '').toLowerCase() === 'size');
        const colors = (colorOpt?.items || []).map(it => ({
          id: String(it?.id ?? it?.label ?? ''),
          label: it?.label ?? String(it?.id ?? ''),
          hex: it?.colors?.[0]?.hex || it?.color_group?.color || it?.color || it?.hex
        })).filter(o => o.hex);
        setColorOptions(colors);
        if (colors.length) {
          setSelectedColorId(colors[0].id);
          setBaseColor(colors[0].hex);
          const svg = garmentRef.current;
          if (svg) {
            const nodes = svg._objects || [];
            nodes.forEach(o => { if ('fill' in o) o.set({ fill: colors[0].hex }); });
            fabricRef.current && fabricRef.current.requestRenderAll();
          }
        }
        const sizes = (sizeOpt?.items || []).map(s => ({ id: String(s?.id ?? s?.label), label: s?.label ?? String(s?.id ?? '') }));
        setSizeOptions(sizes);
        setSelectedSize(sizes[0]?.id || null);
      } catch (e) {
        // ignore
      }
    })();
    return () => controller.abort();
  }, [blueprintId, providerId]);

  // Fetch variants for selected provider
  useEffect(() => {
    if (!blueprintId || !chosenProviderId) return;
    const controller = new AbortController();
    (async () => {
      try {
        const data = await api.getProviderVariants(blueprintId, chosenProviderId);
        const arr = Array.isArray(data?.variants) ? data.variants
          : Array.isArray(data?.data) ? data.data
            : Array.isArray(data) ? data
              : [];
        setVariants(arr);
      } catch (e) {
        setVariants([]);
      }
    })();
    return () => controller.abort();
  }, [blueprintId, chosenProviderId]);



  const updateZoom = z => {
    const c = fabricRef.current; if (!c) return;
    const p = new fabric.Point(c.getWidth() / 2, c.getHeight() / 2);
    c.zoomToPoint(p, z); setZoom(z);
  };

  const addText = () => {
    const c = fabricRef.current; if (!c) return;
    const t = new fabric.IText('Text', { fontSize: 28, fill: '#111', editingBorderColor: '#6c63ff' });
    t.__uid = crypto.randomUUID(); c.add(t); t.center(); c.setActiveObject(t); c.requestRenderAll();
  };

  const addImage = e => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      fabric.Image.fromURL(reader.result, img => {
        img.__uid = crypto.randomUUID(); img.scaleToWidth(120);
        fabricRef.current.add(img); img.center(); fabricRef.current.setActiveObject(img);
        fabricRef.current.requestRenderAll();
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const removeActive = () => {
    const c = fabricRef.current; const a = c.getActiveObject(); if (!a) return;
    c.remove(a); c.discardActiveObject(); c.requestRenderAll();
  };

  const selectLayer = l => {
    const c = fabricRef.current; c.setActiveObject(l.ref); c.requestRenderAll();
  };

  const exportPrintAreaBlob = async () => {
    const c = fabricRef.current, area = printAreaRef.current, svg = garmentRef.current;
    if (!c || !area) return null;
    const placeholder = printAreaRatio?.placeholder || null;
    const targetW = placeholder?.width ? Number(placeholder.width) : null;
    const vp = c.viewportTransform ? c.viewportTransform.slice() : null;
    const prevG = svg ? svg.visible : null;
    const prevA = area.visible;
    const prevBg = c.backgroundColor;
    // Normalize view to compute absolute bounds
    c.setViewportTransform([1, 0, 0, 1, 0, 0]);
    const bounds = area.getBoundingRect();
    // Hide garment and overlay; ensure fully transparent background
    if (svg) svg.set({ visible: false });
    area.set({ visible: false });
    c.backgroundColor = 'rgba(0,0,0,0)';
    c.requestRenderAll();
    const multiplier = targetW && bounds.width ? (targetW / bounds.width) : 1;
    const dataUrl = c.toDataURL({
      format: 'png',
      backgroundColor: 'rgba(0,0,0,0)',
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
      multiplier
    });
    if (vp) c.setViewportTransform(vp);
    if (svg && prevG != null) svg.set({ visible: prevG });
    area.set({ visible: prevA });
    c.backgroundColor = prevBg;
    c.requestRenderAll();
    return await (await fetch(dataUrl)).blob();
  };

  const setColor = color => {
    setBaseColor(color);
    // update garment fill
    const svg = garmentRef.current;
    if (svg) {
      if ('fill' in svg) svg.set({ fill: color });
      const list = svg._objects || [];
      list.forEach(o => { if ('fill' in o) o.set({ fill: color }); });
    }
    // subtle tint in print area
    const area = printAreaRef.current;
    if (area) area.set({ fill: new fabric.Color(color).setAlpha(0.08).toRgba() });
    fabricRef.current.requestRenderAll();
  };

  const selectedVariantId = useMemo(() => {
    if (!variants.length || !selectedSize || !selectedColorId) return null;
    const selSize = sizeOptions.find(s => String(s.id) === String(selectedSize))?.label || '';
    const selColor = colorOptions.find(c => String(c.id) === String(selectedColorId))?.label || '';
    const wantSize = String(selectedSize);
    const wantColor = String(selectedColorId);
    for (const v of variants) {
      const collected = new Set();
      const add = (val) => { if (val !== undefined && val !== null && val !== '') collected.add(String(val)); };
      // arrays of ids or objects
      if (Array.isArray(v?.options)) {
        v.options.forEach(it => {
          if (typeof it === 'object') {
            add(it.id); add(it.valueId); add(it.option_id);
          } else {
            add(it);
          }
        });
      }
      // object map form e.g. { size: 16, color: 874 } or { '14': true }
      if (v?.options && !Array.isArray(v.options) && typeof v.options === 'object') {
        Object.values(v.options).forEach(add);
      }
      if (Array.isArray(v?.option_ids)) v.option_ids.forEach(add);
      if (Array.isArray(v?.optionValues)) v.optionValues.forEach(add);
      // object forms
      if (v?.option_ids && !Array.isArray(v.option_ids) && typeof v.option_ids === 'object') {
        Object.values(v.option_ids).forEach(add);
      }
      if (v?.option_values && typeof v.option_values === 'object') {
        Object.values(v.option_values).forEach(add);
      }
      // explicit fields
      add(v?.size_id); add(v?.size); add(v?.sizeId);
      add(v?.color_id); add(v?.color); add(v?.colorId);
      if (collected.has(wantSize) && collected.has(wantColor)) {
        return v?.id ?? v?.variant_id ?? v?.variantId ?? null;
      }
      // fallback: name/title label contains size and color labels
      const nm = String(v?.name || v?.title || v?.label || '').toLowerCase();
      if (selSize && selColor && nm.includes(String(selSize).toLowerCase()) && nm.includes(String(selColor).toLowerCase())) {
        return v?.id ?? v?.variant_id ?? v?.variantId ?? null;
      }
    }
    return null;
  }, [variants, selectedSize, selectedColorId, sizeOptions, colorOptions]);

  // Resolve variant id for a given (sizeId, colorId)
  const computeVariantId = useCallback((sizeId, colorId) => {
    if (!variants.length || !sizeId || !colorId) return null;
    const wantSize = String(sizeId);
    const wantColor = String(colorId);
    const sizeLabel = sizeOptions.find(s => String(s.id) === wantSize)?.label || '';
    const colorLabel = colorOptions.find(c => String(c.id) === wantColor)?.label || '';
    for (const v of variants) {
      const set = new Set();
      const add = (val) => { if (val !== undefined && val !== null && val !== '') set.add(String(val)); };
      if (Array.isArray(v?.options)) v.options.forEach(it => { if (typeof it === 'object') { add(it.id); add(it.valueId); add(it.option_id); } else { add(it); } });
      if (v?.options && !Array.isArray(v.options) && typeof v.options === 'object') Object.values(v.options).forEach(add);
      if (Array.isArray(v?.option_ids)) v.option_ids.forEach(add);
      if (Array.isArray(v?.optionValues)) v.optionValues.forEach(add);
      if (v?.option_ids && !Array.isArray(v.option_ids) && typeof v.option_ids === 'object') Object.values(v.option_ids).forEach(add);
      if (v?.option_values && typeof v.option_values === 'object') Object.values(v.option_values).forEach(add);
      add(v?.size_id); add(v?.size); add(v?.sizeId);
      add(v?.color_id); add(v?.color); add(v?.colorId);
      if (set.has(wantSize) && set.has(wantColor)) return v?.id ?? v?.variant_id ?? v?.variantId ?? null;
      const nm = String(v?.name || v?.title || v?.label || '').toLowerCase();
      if (sizeLabel && colorLabel && nm.includes(sizeLabel.toLowerCase()) && nm.includes(colorLabel.toLowerCase())) {
        return v?.id ?? v?.variant_id ?? v?.variantId ?? null;
      }
    }
    return null;
  }, [variants, sizeOptions, colorOptions]);

  // Check if a size has a valid variant with the selected color
  const isSizeAvailable = useCallback((sizeId) => {
    if (!selectedColorId) return true;
    return !!computeVariantId(sizeId, selectedColorId);
  }, [computeVariantId, selectedColorId]);

  // Auto-select first available size on color change
  useEffect(() => {
    const avail = sizeOptions.filter(s => isSizeAvailable(s.id));
    if (!avail.length) { setSelectedSize(null); return; }
    if (!avail.some(s => String(s.id) === String(selectedSize))) {
      setSelectedSize(avail[0].id);
    }
  }, [selectedColorId, sizeOptions, isSizeAvailable, selectedSize]);

  // Fetch print area ratios for the selected variant (moved below selectedVariantId)
  useEffect(() => {
    if (!blueprintId || !chosenProviderId || !selectedVariantId) { setPrintAreaRatio(null); return; }
    const controller = new AbortController();
    (async () => {
      try {
        const data = await api.getVariantPrintArea(blueprintId, chosenProviderId, selectedVariantId);

        console.log(data);

        if (data && (data.widthRatio || data.heightRatio || data.aspect)) setPrintAreaRatio({
          widthRatio: Number(data.widthRatio) || null,
          heightRatio: Number(data.heightRatio) || null,
          xRatio: data.xRatio != null ? Number(data.xRatio) : null,
          yRatio: data.yRatio != null ? Number(data.yRatio) : null,
          aspect: data.aspect != null ? Number(data.aspect) : null
        });
        else setPrintAreaRatio(null);
      } catch {
        setPrintAreaRatio(null);
      }
    })();
    return () => controller.abort();
  }, [blueprintId, chosenProviderId, selectedVariantId]);

  // Show/update dotted boundary for selected variant (placed after selectedVariantId)
  useEffect(() => {
    const c = fabricRef.current, svg = garmentRef.current, area = printAreaRef.current;
    if (!c || !svg || !area) return;
    if (!selectedVariantId) { area.set({ visible: false }); c.requestRenderAll(); return; }
    let w, h;
    if (printAreaRatio?.placeholder?.width && printAreaRatio?.placeholder?.height) {
      const maxW = svg.getScaledWidth() * 0.38;
      const maxH = svg.getScaledHeight() * 0.45;
      const pw = Number(printAreaRatio.placeholder.width);
      const ph = Number(printAreaRatio.placeholder.height);
      const s = Math.min(maxW / pw, maxH / ph);
      w = pw * s; h = ph * s;
    } else if (printAreaRatio?.widthRatio || printAreaRatio?.heightRatio) {
      w = svg.getScaledWidth() * (printAreaRatio?.widthRatio || 0.38);
      h = svg.getScaledHeight() * (printAreaRatio?.heightRatio || 0.45);
    } else if (printAreaRatio?.aspect) {
      const maxW = svg.getScaledWidth() * 0.38;
      const maxH = svg.getScaledHeight() * 0.45;
      const aspect = printAreaRatio.aspect || 1;
      let tw = maxW, th = tw / aspect;
      if (th > maxH) { th = maxH; tw = th * aspect; }
      w = tw; h = th;
    } else {
      w = svg.getScaledWidth() * 0.38;
      h = svg.getScaledHeight() * 0.45;
    }
    area.set({ width: w, height: h, visible: true });
    // Position: center on garment; if ratios for x/y exist, offset from top-left
    if (printAreaRatio?.xRatio != null && printAreaRatio?.yRatio != null) {
      const topLeftX = svg.getCenterPoint().x - svg.getScaledWidth() / 2;
      const topLeftY = svg.getCenterPoint().y - svg.getScaledHeight() / 2;
      const cx = topLeftX + (printAreaRatio.xRatio * svg.getScaledWidth());
      const cy = topLeftY + (printAreaRatio.yRatio * svg.getScaledHeight());
      area.set({ left: cx, top: cy, originX: 'center', originY: 'center' });
    } else {
      area.center();
    }
    c.requestRenderAll();
  }, [selectedVariantId, printAreaRatio]);

  const [rightSideBarMode, setrightSideBarMode] = useState("Product")
  return (
    <div className="designer-root">
      <header className="designer-top">
        <div className="brand">Print Designer</div>
        <div className="lang">EN</div>
      </header>
      <div className="designer-main">
        <aside className="left">
          <div className="tabs">
            <div className="tab active">LAYERS</div>
            <div className="tab">FILES</div>
            <div className="tab">PROJECTS</div>
          </div>
          <div className="toolbar">
            <button onClick={addText}>Text</button>
            <label className="btn">
              Image
              <input type="file" accept="image/*" onChange={addImage} />
            </label>
          </div>
          <div className="layers">
            {layers.map(l => (
              <div key={l.id} className={'layer' + (activeId === l.id ? ' active' : '')} onClick={() => selectLayer(l)}>
                <span>{l.name}</span>
                <button className="remove" onClick={removeActive} title="Delete">🗑</button>
              </div>
            ))}
          </div>
        </aside>
        <section className="center">
          {(blueprintId || providerId) && (
            <div className="design-context">
              {blueprintId && <span>Blueprint: {blueprintId}</span>}
              {providerId && <span>Provider: {providerId}</span>}
            </div>
          )}
          <canvas id="editor-canvas" ref={canvasRef} />
          <div className="zoom">
            <button onClick={() => updateZoom(Math.max(0.2, +(zoom - 0.1).toFixed(2)))}>-</button>
            <input type="range" min="0.2" max="3" step="0.05" value={zoom} onChange={e => updateZoom(+e.target.value)} />
            <button onClick={() => updateZoom(Math.min(3, +(zoom + 0.1).toFixed(2)))}>+</button>
            <div className="pct">{Math.round(zoom * 100)}%</div>
          </div>
        </section>
        <aside className="right">
          <div className="d-flex justify-content-center">
            <button className="btn btn-outline-primary m-1" onClick={() => setrightSideBarMode("Product")}>Variant</button>
            <button className="btn btn-outline-primary  m-1" onClick={() => setrightSideBarMode("Preview")}>Preview</button>
          </div>
          {rightSideBarMode === "Product" ?
            <>
              <div className="right-title">PRODUCT</div>
              <div className="colors">
                <div className="label">Color</div>
                <div className="swatches">
                  {colorOptions.length ? colorOptions.map(opt => (
                    <button
                      key={opt.id}
                      className="swatch"
                      title={opt.label}
                      style={{ background: opt.hex, outline: selectedColorId === opt.id ? '2px solid #6c63ff' : 'none' }}
                      onClick={() => { setSelectedColorId(opt.id); setColor(opt.hex); }}
                    />
                  )) : null}
                </div>
              </div>
              {/* <div className="price">
            <div className="label">Price</div>
            <div>0 ₽</div>
          </div> */}
              <div className="sizes">
                <div className="row head"><div>Size</div></div>
                <div className="d-flex flex-wrap">
                  {sizeOptions.filter(s => isSizeAvailable(s.id)).length ? (
                    sizeOptions.filter(s => isSizeAvailable(s.id)).map(s => (
                      <button
                        key={s.id}
                        className={`m-1 btn ${selectedSize === s.id ? 'btn-primary' : 'btn-outline-primary'}`}
                        onClick={() => setSelectedSize(s.id)}
                        title={s.label}
                      >
                        {s.label}
                      </button>
                    ))
                  ) : (
                    <span className="text-muted small">No sizes</span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-muted small">Variant ID: {selectedVariantId || '—'}</span>
              </div>
              <button
                className="order"
                disabled={uploading}
                onClick={async () => {
                  try {
                    setUploading(true);
                    const blob = await exportPrintAreaBlob();
                    if (!blob) return;
                    const up = await api.uploadToCloudinary(blob);
                    console.log('cloudinary_upload_result:', up);
                    const imageUrl = up?.secure_url || up?.url;
                    if (!imageUrl || !selectedVariantId || !chosenProviderId || !blueprintId) return;
                    // Basic transforms from fabric export (centered, scale 1, angle 0)
                    const transforms = {
                      x: 0.5, y: 0.5, scale: 1, angle: 0,
                      pattern: { spacing_x: 1, spacing_y: 2, scale: 3, offset: 4 }
                    };
                    const payload = {
                      image_url: imageUrl,
                      blueprint_id: Number(blueprintId),
                      print_provider_id: Number(chosenProviderId),
                      variant_id: Number(selectedVariantId),
                      transforms
                    };
                    console.log('create_product_payload:', payload);
                    const created = await api.createProduct(payload);
                    console.log('printify_create_product:', created);
                  } finally {
                    setUploading(false);
                  }
                }}
              >
                {uploading ? 'Uploading…' : 'Order'}
              </button>
            </>
            : <>
              <div className="right-title">Preview</div>
            </>
          }
        </aside>
      </div>
    </div>
  );
};

export default Designer;


