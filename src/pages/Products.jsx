import React, { useEffect, useState, useContext } from 'react';
import { Link } from 'react-router-dom/cjs/react-router-dom.min';
import AppContext from '../components/context/appContext';

const Products = () => {
  const { api } = useContext(AppContext);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    api.getBlueprints()
      .then(d => { if (mounted) { setItems(Array.isArray(d) ? d : []); setLoading(false); } })
      .catch(e => { if (mounted) { setError(e.message || 'Error'); setLoading(false); } });
    return () => { mounted = false; };
  }, [api]);

  if (loading) return <div className="container py-4">Loading...</div>;
  if (error) return <div className="container py-4 text-danger">Error: {error}</div>;

  return (
    <div className="container py-4">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h3 className="mb-0">Products</h3>
        <small className="text-muted">{items.length} items</small>
      </div>
      <div className="row g-3">
        {items.map(p => (
          <div key={p.id} className="col-12 col-sm-6 col-md-4 col-lg-3">
            <Link to={`/products/${p.id}`} className="text-decoration-none text-reset">
              <div className="card h-100">
                {p.images?.[0] && <img src={p.images[0]} className="card-img-top" alt={p.title} />}
                <div className="card-body">
                  <h6 className="card-title mb-1">{p.title}</h6>
                  <div className="text-muted small">{p.brand}{p.model ? ` • ${p.model}` : ''}</div>
                </div>
              </div>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Products;


