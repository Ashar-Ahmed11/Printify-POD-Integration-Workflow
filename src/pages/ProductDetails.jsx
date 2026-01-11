import React, { useEffect, useMemo, useState, useContext } from 'react';
import { useParams, Link } from 'react-router-dom/cjs/react-router-dom.min';
import AppContext from '../components/context/appContext';


const ProductDetails = () => {
    const { api } = useContext(AppContext);
    const { id } = useParams();
    const [data, setData] = useState(null);
    const [active, setActive] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [providers, setProviders] = useState([]);
    const [shipMap] = useState({});

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        Promise.all([api.getBlueprint(id), api.getPrintProviders(id)])
            .then(([d, p]) => { if (mounted) { setData(d); setProviders(p?.data || (Array.isArray(p) ? p : [])); setActive(0); setLoading(false); } })
            .catch(e => { if (mounted) { setError(e.message || 'Error'); setLoading(false); } });
        return () => { mounted = false; };
    }, [api, id]);
    const fmtMoney = (cents) => (typeof cents === 'number' && !Number.isNaN(cents)) ? `USD ${(cents / 100).toFixed(2)}` : '—';
    const getOpt = (pp, type) => (pp?.options || []).find(o => o.type === type);
    const getColorHex = (item) => (item?.colors?.[0]?.hex) || (item?.color_group?.color) || '#ddd';


    console.log(providers);

    if (loading) return <div className="container py-4">Loading...</div>;
    if (error) return <div className="container py-4 text-danger">Error: {error}</div>;
    if (!data) return null;
    const images = data.images || [];

    return (
        <div className="container py-4">
            <div className="d-flex align-items-center justify-content-between mb-3">
                <h4 className="mb-0">{data.title}</h4>
                <Link to="/products" className="btn btn-sm btn-outline-secondary">Back</Link>
            </div>
            <div className="row g-3">
                <div className="col-12 col-lg-6">
                    {images[active] && <img src={`https://res.cloudinary.com/dextrzp2q/image/fetch/f_webp/q_60/${images[active]}`} alt={data.title} className="img-fluid rounded border" />}
                    <div className="d-flex gap-2 mt-2 flex-wrap">
                        {images.map((src, i) => (
                            <button key={src} className={'btn p-0 border-0'} onClick={() => setActive(i)}>
                                <img src={`https://res.cloudinary.com/dextrzp2q/image/fetch/f_webp/q_60/${src}`} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6, border: i === active ? '2px solid #6c63ff' : '1px solid #ddd' }} />
                            </button>
                        ))}
                    </div>
                </div>
                <div className="col-12 col-lg-6">
                    <div className="card">
                        <div className="card-body">
                            <div className="mb-2 text-muted small">{data.brand}{data.model ? ` • ${data.model}` : ''}</div>
                            {data.description && <div className="mb-3" dangerouslySetInnerHTML={{ __html: data.description }} />}

                            {/* <button className="btn btn-outline-primary">Add to project</button> */}
                        </div>
                    </div>
                </div>

            </div>
            <div className="mb-2 fw-semibold d-flex align-items-center justify-content-between">
                <span>Print providers</span>
                <small className="text-muted">{Array.isArray(providers) ? providers.length : 0} found</small>
            </div>
            <ul className="list-group my-4">
                {providers.map((pp) => {
                    const sizeOpt = getOpt(pp, 'size');
                    const colorOpt = getOpt(pp, 'color');
                    const tags = Array.isArray(pp.tags) ? pp.tags : [];
                    const tagA = tags[0], tagB = tags[1], moreCnt = Math.max(0, tags.length - 2);
                    const minShip = pp?.min_shipping_prices?.standard ?? pp?.min_shipping?.find?.(m => m.method === 'standard' && m.country)?.rate_first;
                    const printAreas = Array.isArray(pp.print_position) ? pp.print_position : [];
                    return (
                        <li key={pp.id} className="list-group-item">
                            <div className="d-flex justify-content-between align-items-start flex-wrap">
                                <div className="mb-2">
                                    <div className="d-flex align-items-center gap-2">
                                        <h6 className="mb-0">{pp.name || `Provider #${pp.id}`}</h6>
                                        {tagA && <span className="badge text-bg-light">{tagA}</span>}
                                        {tagB && <span className="badge text-bg-light">{tagB}</span>}
                                        {moreCnt > 0 && <span className="text-muted small">+{moreCnt} more</span>}
                                    </div>
                                    <div className="text-muted small mt-1">Location • {pp?.location?.country || '—'}</div>
                                </div>
                                <div className="d-flex gap-2">
                                    <button className="btn btn-sm btn-outline-secondary">Provider info</button>
                                    <a className="btn btn-sm btn-primary" href={`/?blueprint=${id}&provider=${pp.id}`}>Start designing</a>
                                </div>
                            </div>
                            <div className="row text-muted small mt-2">
                                <div className="col-6 col-md-3 mb-2">
                                    <div>Price</div>
                                    <div>From {fmtMoney(pp.min_price)}</div>
                                    {typeof pp.min_price_subscription === 'number' && <div>From {fmtMoney(pp.min_price_subscription)} with Premium</div>}
                                </div>
                                <div className="col-6 col-md-3 mb-2">
                                    <div>Shipping • {pp?.min_shipping ? pp.min_shipping.length : (pp?.min_shipping_prices ? Object.values(pp.min_shipping_prices).filter(Boolean).length : 0)}</div>
                                    <div>From {fmtMoney(minShip)}</div>
                                </div>
                                <div className="col-6 col-md-3 mb-2">
                                    <div>Avg. production time</div>
                                    <div>{pp?.average_business_days_in_production ? `${pp.average_business_days_in_production} days` : '—'}</div>
                                </div>
                                <div className="col-6 col-md-3 mb-2">
                                    <div>Print areas • {printAreas.length || 0}</div>
                                    <div className="text-truncate">
                                        {printAreas.slice(0, 2).map((pa) => pa.label).join(', ')}
                                    </div>
                                </div>
                                <div className="col-6 col-md-3 mb-2">
                                    <div>Sizes • {Array.isArray(sizeOpt?.items) ? sizeOpt.items.length : 0}</div>
                                    <div className="text-uppercase">
                                        {(sizeOpt?.items || []).slice(0, 6).map(s => s.label).join(' ')}
                                        {(sizeOpt?.items?.length || 0) > 6 ? ' …' : ''}
                                    </div>
                                </div>
                                <div className="col-6 col-md-9 mb-2 d-flex align-items-center gap-2 flex-wrap">
                                    <div>Colors • {Array.isArray(colorOpt?.items) ? colorOpt.items.length : 0}</div>
                                    <div className="d-flex gap-2 flex-wrap">
                                        {(colorOpt?.items || []).slice(0, 15).map(ci => (
                                            <span key={ci.id} title={ci.label} style={{ width: 14, height: 14, borderRadius: 8, display: 'inline-block', background: getColorHex(ci), border: '1px solid #e0e0e0' }} />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </li>
                    );
                })}
                {!providers?.length && <li className="list-group-item text-muted">No providers available</li>}
            </ul>
        </div>
    );
};

export default ProductDetails;


