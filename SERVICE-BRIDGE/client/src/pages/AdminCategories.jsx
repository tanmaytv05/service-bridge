import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../api.js';
import { useLang } from '../i18n/LanguageContext.jsx';
import { compressImage } from '../utils/compressImage.js';
import { showAlertPopup } from '../utils/otpPopup.js';

export default function AdminCategories() {
  const { t, tCat } = useLang();
  const [items, setItems] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [filterCat, setFilterCat] = useState('all');
  const [name, setName] = useState('');
  const [newItem, setNewItem] = useState({ categorySlug: '', name: '', price: 499, etaLabel: '45 mins', imageData: '' });
  const [editingCatId, setEditingCatId] = useState('');
  const [editingItemId, setEditingItemId] = useState('');
  const [msg, setMsg] = useState({ t: '', ok: true });

  const load = async () => {
    try {
      const [catRes, itemRes] = await Promise.all([
        api.get('/categories', { params: { all: 1 } }),
        api.get('/categories/items'),
      ]);
      const cats = catRes.data.data.items;
      setItems(cats);
      setCatalog(itemRes.data.data.items);
      if (!newItem.categorySlug && cats[0]) {
        setNewItem((prev) => ({ ...prev, categorySlug: cats[0].slug }));
      }
    } catch (e) {
      setMsg({ t: errorText(e), ok: false });
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (fn, okText = '') => {
    setMsg({ t: '', ok: true });
    try {
      await fn();
      await load();
      if (okText) {
        setMsg({ t: okText, ok: true });
        showAlertPopup(okText, 'ServiceBridge', false);
      }
      return true;
    } catch (e) {
      const errMsg = errorText(e);
      setMsg({ t: errMsg, ok: false });
      showAlertPopup(errMsg, 'Error', true);
      return false;
    }
  };

  const onFilePick = async (file, onDone) => {
    if (!file) return;
    try {
      const dataUrl = await compressImage(file);
      onDone(dataUrl);
    } catch (e) {
      setMsg({ t: e.message, ok: false });
    }
  };

  const visibleCatalog = filterCat === 'all' ? catalog : catalog.filter((x) => x.categorySlug === filterCat);

  return (
    <main className="wrap">
      <Link to="/admin/dashboard">{t('backToAdmin')}</Link>
      <h1 style={{ marginTop: 10 }}>{t('serviceCatCatalog')}</h1>
      {msg.t && <p className={msg.ok ? 'ok' : 'error'} role="alert">{msg.t}</p>}

      <section className="split" style={{ alignItems: 'start', marginTop: 12 }}>
        <div>
          <h2>{t('categoriesCommission')}</h2>
          <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/categories', { name }); setName(''); }, 'Category added'); }}>
            <label>{t('newCategory')}<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
            <button className="btn">{t('addCategory')}</button>
          </form>
          <div className="card" style={{ marginTop: 14 }}>
            {items.map((c) => {
              const isEditingCat = editingCatId === c._id;
              return (
                <div key={c._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--bd)' }}>
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{tCat(c.slug, c.name)} {!c.isActive && <em>(inactive)</em>}</strong>
                      <small style={{ display: 'block', color: 'var(--mut)' }}>Commission: {c.commissionPercent ?? 15}%</small>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => setEditingCatId(isEditingCat ? '' : c._id)}
                      >
                        {isEditingCat ? t('close') : 'Edit'}
                      </button>
                      <button className="btn ghost" onClick={() => run(() => api.patch(`/categories/${c._id}`, { isActive: !c.isActive }), 'Status updated')}>
                        {c.isActive ? t('deactivate') : t('activate')}
                      </button>
                    </div>
                  </div>
                  {isEditingCat && (
                    <div className="row" style={{ gap: 8, marginTop: 10, alignItems: 'flex-end', background: 'var(--sf)', padding: 10, borderRadius: 10 }}>
                      <label style={{ flex: 1, minWidth: 140, margin: 0 }}>Name
                        <input
                          value={c.name}
                          onChange={(e) => setItems(items.map((x) => x._id === c._id ? { ...x, name: e.target.value } : x))}
                        />
                      </label>
                      <label style={{ maxWidth: 110, margin: 0 }}>Comm %
                        <input
                          type="number"
                          min="0"
                          max="50"
                          step="0.1"
                          value={c.commissionPercent ?? 15}
                          onChange={(e) => setItems(items.map((x) => x._id === c._id ? { ...x, commissionPercent: Number(e.target.value) } : x))}
                        />
                      </label>
                      <button
                        type="button"
                        className="btn"
                        onClick={async () => {
                          const ok = await run(() => api.patch(`/categories/${c._id}`, { name: c.name, commissionPercent: Number(c.commissionPercent) }), 'Category details saved');
                          if (ok) setEditingCatId('');
                        }}
                      >
                        {t('save')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h2>Service items (prices &amp; images)</h2>
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api.post('/categories/items', newItem);
                setNewItem((prev) => ({ ...prev, name: '', price: 499, etaLabel: '45 mins', imageData: '' }));
              }, 'Service item added');
            }}
          >
            <strong style={{ display: 'block', marginBottom: 8 }}>Add new service item</strong>
            <div className="row" style={{ gap: 10 }}>
              <label style={{ flex: 1, minWidth: 160 }}>Category
                <select value={newItem.categorySlug} onChange={(e) => setNewItem({ ...newItem, categorySlug: e.target.value })} required>
                  {items.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 160 }}>Service name
                <input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="e.g. AC Service & Repair" required />
              </label>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <label style={{ flex: 1, minWidth: 110 }}>Price (₹)
                <input type="number" min="1" max="1000000" value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: Number(e.target.value) })} required />
              </label>
              <label style={{ flex: 1, minWidth: 110 }}>ETA label
                <input value={newItem.etaLabel} onChange={(e) => setNewItem({ ...newItem, etaLabel: e.target.value })} placeholder="44 mins" />
              </label>
            </div>
            <div className="row" style={{ gap: 10, alignItems: 'flex-end' }}>
              <label style={{ flex: 1, minWidth: 180 }}>Image URL (or upload below)
                <input value={newItem.imageData.startsWith('data:') ? '' : newItem.imageData} onChange={(e) => setNewItem({ ...newItem, imageData: e.target.value })} placeholder="https://..." />
              </label>
              <label style={{ flex: 1, minWidth: 160 }}>Upload image
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onFilePick(e.target.files?.[0], (url) => setNewItem({ ...newItem, imageData: url }))} />
              </label>
            </div>
            {newItem.imageData && (
              <div style={{ margin: '8px 0' }}>
                <img src={newItem.imageData} alt="Preview" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--bd)' }} />
              </div>
            )}
            <button className="btn">Add service item</button>
          </form>

          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', margin: '14px 0 8px' }}>
            <strong>Catalog items ({visibleCatalog.length})</strong>
            <select style={{ maxWidth: 200 }} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">All categories</option>
              {items.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {visibleCatalog.map((item) => {
              const isEditing = editingItemId === item._id;
              return (
                <div className="card" key={item._id} style={{ padding: 12 }}>
                  <div className="row" style={{ gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
                    <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                      {item.imageData ? (
                        <img
                          src={item.imageData}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            setMsg({ t: `Image URL for "${item.name}" could not be loaded. Use a direct image link (.jpg/.png/.webp) or Upload image.`, ok: false });
                          }}
                          style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10, background: '#f2f7f4' }}
                        />
                      ) : (
                        <div style={{ width: 56, height: 56, borderRadius: 10, background: '#eff6f2', display: 'grid', placeItems: 'center', fontWeight: 700, color: 'var(--g)' }}>
                          {item.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <strong>{item.name}</strong>
                        <div><small>{item.categorySlug} · ₹{item.price} · {item.etaLabel || '—'} {!item.isActive && '· Hidden'}</small></div>
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className={isEditing ? 'btn' : 'btn ghost'}
                        onClick={() => setEditingItemId(isEditing ? '' : item._id)}
                      >
                        {isEditing ? t('close') : 'Edit'}
                      </button>
                      <button className="btn ghost" onClick={() => run(() => api.patch(`/categories/items/${item._id}`, { isActive: !item.isActive }), 'Visibility updated')}>
                        {item.isActive ? 'Hide' : 'Show'}
                      </button>
                      <button className="btn ghost" onClick={() => run(() => api.delete(`/categories/items/${item._id}`), 'Item deleted')}>
                        Delete
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div style={{ display: 'grid', gap: 10, marginTop: 12, padding: 12, borderRadius: 10, background: 'var(--sf)', border: '1px solid var(--bd)' }}>
                      <div className="row" style={{ gap: 10 }}>
                        <label style={{ flex: 1, minWidth: 150, margin: 0 }}>Category
                          <select
                            value={
                              items.some((c) => c.slug === item.categorySlug)
                                ? item.categorySlug
                                : (items.find((c) => ['ac-repair', 'ac-install-and-repair'].includes(c.slug) && ['ac-repair', 'ac-install-and-repair'].includes(item.categorySlug))?.slug || item.categorySlug)
                            }
                            onChange={(e) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, categorySlug: e.target.value } : x))}
                          >
                            {!items.some((c) => c.slug === item.categorySlug || (['ac-repair', 'ac-install-and-repair'].includes(c.slug) && ['ac-repair', 'ac-install-and-repair'].includes(item.categorySlug))) && (
                              <option value={item.categorySlug}>{item.categorySlug}</option>
                            )}
                            {items.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                          </select>
                        </label>
                        <label style={{ flex: 1, minWidth: 160, margin: 0 }}>Service name
                          <input
                            value={item.name}
                            onChange={(e) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, name: e.target.value } : x))}
                          />
                        </label>
                        <label style={{ maxWidth: 110, margin: 0 }}>Price (₹)
                          <input
                            type="number"
                            min="1"
                            max="1000000"
                            value={item.price}
                            onChange={(e) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, price: Number(e.target.value) } : x))}
                          />
                        </label>
                        <label style={{ maxWidth: 110, margin: 0 }}>ETA
                          <input
                            value={item.etaLabel || ''}
                            onChange={(e) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, etaLabel: e.target.value } : x))}
                          />
                        </label>
                      </div>
                      <div className="row" style={{ gap: 8, justifyContent: 'space-between', alignItems: 'flex-end' }}>
                        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                          <label style={{ margin: 0, fontSize: 12, maxWidth: 190 }}>
                            Upload image
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => onFilePick(e.target.files?.[0], (url) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, imageData: url } : x)))}
                            />
                          </label>
                          <label style={{ margin: 0, fontSize: 12, maxWidth: 190 }}>
                            Or image URL
                            <input
                              value={item.imageData?.startsWith('data:') ? '' : (item.imageData || '')}
                              placeholder="https://..."
                              onChange={(e) => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, imageData: e.target.value } : x))}
                            />
                          </label>
                          {item.imageData && (
                            <button type="button" className="btn ghost" onClick={() => setCatalog(catalog.map((x) => x._id === item._id ? { ...x, imageData: '' } : x))}>
                              Remove image
                            </button>
                          )}
                        </div>
                        <div className="row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn ghost"
                            onClick={() => { setEditingItemId(''); load(); }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={async () => {
                              const ok = await run(
                                () => api.patch(`/categories/items/${item._id}`, {
                                  categorySlug: item.categorySlug,
                                  name: item.name,
                                  price: Number(item.price),
                                  etaLabel: item.etaLabel,
                                  imageData: item.imageData,
                                }),
                                'Service item saved'
                              );
                              if (ok) setEditingItemId('');
                            }}
                          >
                            Save changes
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
