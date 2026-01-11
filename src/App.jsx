import './App.css';
import { Switch, Route, Link } from 'react-router-dom/cjs/react-router-dom.min';
import Designer from './editor/Designer';
import Products from './pages/Products';
import ProductDetails from './pages/ProductDetails';

function App() {
  return (
    <>
      <nav className="navbar navbar-light bg-light px-3">
        <Link to="/" className="navbar-brand mb-0 h1">Designer</Link>
        <div>
          <Link to="/products" className="btn btn-outline-primary btn-sm">Products</Link>
        </div>
      </nav>
      <Switch>
        <Route path="/" exact>
          <Designer />
        </Route>
        <Route path="/products" exact>
          <Products />
        </Route>
        <Route path="/products/:id" exact>
          <ProductDetails />
        </Route>
      </Switch>
    </>

  );
}

export default App;
