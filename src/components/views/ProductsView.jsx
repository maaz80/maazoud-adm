import React, { useState, useEffect } from 'react';
import { FiPlus, FiEdit3, FiTrash2, FiCheck, FiX } from 'react-icons/fi';
import Editor from '../Editor';
import {
  isComboProduct,
  isPerfumeProduct,
  getProductType,
  getAvailableSizes,
  getSizePrice,
  getSizeStock,
  isSizeOutOfStock,
  extractComboItems,
  extractComboBaseSize,
  cleanProductDescription
} from '../../utils/helpers';

function SequenceCell({ product, onUpdateSequence }) {
  const [val, setVal] = useState(product.sequence_order == null ? '' : String(product.sequence_order));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setVal(product.sequence_order == null ? '' : String(product.sequence_order));
  }, [product.sequence_order]);

  const currentPropSeq = product.sequence_order == null ? '' : String(product.sequence_order);
  const isDirty = val !== currentPropSeq;

  const handleSave = async () => {
    if (!isDirty || saving) return;
    setSaving(true);
    const success = await onUpdateSequence(product.id, val);
    setSaving(false);
    if (success) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div className="flex items-center justify-center gap-1.5">
      <input
        type="number"
        min="1"
        step="1"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={handleSave}
        onKeyDown={handleKeyDown}
        placeholder="-"
        title="Storefront sequence number (1 = 1st). Press Enter or click outside to save."
        className={`w-14 text-center text-xs font-bold rounded py-1 px-1.5 border transition-all ${
          saved
            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
            : isDirty
            ? 'border-amber-400 bg-amber-50 text-stone-900 ring-1 ring-amber-400'
            : val !== ''
            ? 'border-stone-300 bg-stone-50 text-[#8c6239] font-black'
            : 'border-stone-200 bg-white text-stone-400'
        } focus:ring-1 focus:ring-[#8c6239] focus:outline-none`}
      />
      {saving ? (
        <span className="text-[10px] text-stone-400 animate-spin">⏳</span>
      ) : saved ? (
        <span className="text-emerald-600 font-bold text-xs" title="Saved">
          <FiCheck size={14} />
        </span>
      ) : isDirty ? (
        <button
          type="button"
          onClick={handleSave}
          className="text-[9px] bg-[#8c6239] hover:bg-stone-900 text-white px-1.5 py-0.5 rounded font-bold uppercase transition-colors cursor-pointer"
          title="Save sequence"
        >
          Save
        </button>
      ) : null}
    </div>
  );
}

export default function ProductsView({
  activeTab,
  products,
  showProductForm,
  setShowProductForm,
  editingProduct,
  setEditingProduct,
  newProduct,
  setNewProduct,
  handleAddProduct,
  savingProduct = false,
  categories,
  uploading,
  uploadingVideo = false,
  handleImageUpload,
  handleVideoUpload,
  handleImageDelete,
  handleToggleStock,
  handleDeleteProduct,
  handleUpdateSequenceOrder
}) {
  const [videoInputTab, setVideoInputTab] = useState('upload');

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setVideoInputTab('upload');
    setNewProduct({
      name: '',
      category: [],
      image: '',
      images: [],
      productType: 'regular',
      comboOrigPrice: '',
      comboPrice: '',
      comboBaseSize: '',
      comboItems: ['', '', ''],
      price3mlOrig: '',
      price3mlOffer: '',
      price6mlOrig: '',
      price6mlOffer: '',
      baseCost3ml: '',
      baseCost6ml: '',
      inspiredBy: '',
      description: '',
      isOutOfStock: false,
      isOutOfStock3ml: false,
      isOutOfStock6ml: false,
      stock3ml: '',
      stock6ml: '',
      sequenceOrder: '',
      perfumeSizes: { '10ml': false, '20ml': false, '50ml': true },
      price10mlOrig: '',
      price10mlOffer: '',
      baseCost10ml: '',
      stock10ml: '',
      isOutOfStock10ml: false,
      price20mlOrig: '',
      price20mlOffer: '',
      baseCost20ml: '',
      stock20ml: '',
      isOutOfStock20ml: false,
      price50mlOrig: '',
      price50mlOffer: '',
      baseCost50ml: '',
      stock50ml: '',
      isOutOfStock50ml: false,
      seoTitle: '',
      seoDescription: '',
      videoUrl: '',
      videoThumbnail: '',
      faqs: []
    });
    setShowProductForm(true);
  };

  const handleCloseModal = () => {
    setShowProductForm(false);
    setEditingProduct(null);
  };

  useEffect(() => {
    if (showProductForm) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          handleCloseModal();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [showProductForm]);

  if (activeTab !== 'products') return null;

  return (
    <div className="space-y-6 font-sans">

      <div className="flex justify-between items-center gap-4">
        <span className="text-xs uppercase font-bold tracking-wider text-stone-500">{products.length} Products Cataloged</span>
        <button
          type="button"
          onClick={handleOpenAddModal}
          className="bg-black hover:bg-[#8c6239] text-white px-4 py-2 text-xs font-bold uppercase tracking-wider rounded transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
        >
          <FiPlus size={14} />
          Add Product
        </button>
      </div>

      {showProductForm && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs font-sans animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseModal();
            }
          }}
        >
          <div className="relative bg-white rounded-lg max-w-4xl w-full shadow-2xl overflow-hidden border border-stone-200 my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
              <div>
                <span className="text-[9px] uppercase font-bold text-[#8c6239] tracking-widest block">
                  Product Catalog
                </span>
                <h3 className="text-sm font-bold text-stone-900">
                  {editingProduct ? `Edit Product: ${editingProduct.name}` : (newProduct.productType === 'perfume' ? "Create New Perfume Product" : (newProduct.productType === 'combo' ? "Create New Combo Product" : "Create New Attar Product"))}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 rounded-md transition-colors cursor-pointer text-lg font-bold leading-none flex items-center justify-center"
                title="Close modal (Esc)"
              >
                <FiX size={18} />
              </button>
            </div>

            {/* Modal Scrollable Form */}
            <form onSubmit={handleAddProduct} className="p-6 space-y-6 overflow-y-auto flex-1">

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">Product Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Kashmiri Kasturi Musk Imperial"
                value={newProduct.name}
                onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
              />
            </div>
            <div className="md:col-span-1">
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">Product Type</label>
              <select
                value={newProduct.productType}
                onChange={(e) => setNewProduct({ ...newProduct, productType: e.target.value })}
                className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
              >
                <option value="regular">Regular Attar (3ml / 6ml)</option>
                <option value="combo">Combo Product</option>
                <option value="perfume">Perfume (10ml / 20ml / 50ml)</option>
              </select>
            </div>
            <div className="md:col-span-1">
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                Display Seq # (1 = 1st)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 1, 2, 3..."
                value={newProduct.sequenceOrder ?? ''}
                onChange={e => setNewProduct({ ...newProduct, sequenceOrder: e.target.value })}
                className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-bold text-[#8c6239]"
                title="Customer storefront display sequence (1 appears first, 2 appears second...)"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-2">Categories (Select all that apply)</label>
              <div className="flex flex-wrap gap-3 p-3 bg-stone-50 border border-stone-200 rounded">
                {categories.map(c => {
                  const isChecked = Array.isArray(newProduct.category)
                    ? newProduct.category.includes(c.id)
                    : newProduct.category === c.id;
                  return (
                    <label key={c.id} className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer bg-white px-3 py-1.5 rounded border border-stone-250 hover:border-[#8c6239] transition-all">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          let current = Array.isArray(newProduct.category)
                            ? [...newProduct.category]
                            : (newProduct.category ? [newProduct.category] : []);
                          if (e.target.checked) {
                            if (!current.includes(c.id)) {
                              current.push(c.id);
                            }
                          } else {
                            current = current.filter(id => id !== c.id);
                          }
                          setNewProduct({ ...newProduct, category: current });
                        }}
                        className="accent-[#8c6239] cursor-pointer"
                      />
                      <span>{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* MULTIPLE IMAGES GALLERY CAROUSEL MANAGER */}
            <div className="md:col-span-3 space-y-3 pt-2">
              <label className="block text-[10px] font-bold text-stone-700 uppercase tracking-wider">
                Product Image Gallery (First image acts as main thumbnail, rest are carousel slides)
              </label>

              {newProduct.images && newProduct.images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 p-3 bg-stone-50 rounded border border-stone-200">
                  {newProduct.images.map((url, idx) => (
                    <div key={idx} className="relative aspect-4/5 rounded border border-stone-200 bg-white overflow-hidden group">
                      <img src={url} className="w-full h-full object-cover" alt="" />
                      <button
                        type="button"
                        onClick={() => {
                          handleImageDelete(url);
                          const updated = [...newProduct.images];
                          updated.splice(idx, 1);
                          setNewProduct({ ...newProduct, images: updated });
                        }}
                        className="absolute top-1 right-1 bg-red-600 text-white p-1 rounded-full text-[9px] hover:bg-red-750 shadow cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Remove Image"
                      >
                        &times;
                      </button>
                      {idx === 0 && (
                        <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[8px] uppercase tracking-wider font-bold py-0.5 text-center">
                          Main
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[9px] font-semibold text-stone-500 uppercase tracking-wider mb-1">
                    Upload Gallery Image {uploading && "(Uploading...)"}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files[0];
                      if (file) {
                        const url = await handleImageUpload(file, 'products');
                        if (url) {
                          const currentImages = newProduct.images || [];
                          setNewProduct({ ...newProduct, images: [...currentImages, url] });
                        }
                      }
                    }}
                    className="w-full text-xs text-stone-500 border border-stone-200 rounded p-1.5 bg-stone-50 cursor-pointer focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-semibold text-stone-500 uppercase tracking-wider mb-1">Or Paste Image URL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="admin-gallery-url"
                      placeholder="e.g. /images/rose_bottle_angle.jpg"
                      className="flex-1 bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const input = document.getElementById('admin-gallery-url');
                        if (input && input.value.trim()) {
                          const currentImages = newProduct.images || [];
                          setNewProduct({ ...newProduct, images: [...currentImages, input.value.trim()] });
                          input.value = '';
                        }
                      }}
                      className="bg-black hover:bg-[#8c6239] text-white px-4 text-xs font-bold uppercase rounded cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* PRODUCT PACKAGING / MAKING VIDEO (VERTICAL SHORTS / REELS) */}
            <div className="md:col-span-3 space-y-3 pt-3 border-t border-stone-200">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-[11px] font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="text-sm">🎬</span> Product Packaging / Making Video
                    <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-1.5 py-0.5 rounded tracking-normal normal-case">
                      Vertical (9:16 Reel/Short)
                    </span>
                  </label>
                  <p className="text-[10px] text-stone-500 mt-0.5">
                    Upload a vertical video of packaging/making, or paste an Instagram Reel URL. Plays inside the site without redirecting.
                  </p>
                </div>
                {(newProduct.videoUrl || newProduct.videoThumbnail) && (
                  <button
                    type="button"
                    onClick={() => setNewProduct({ ...newProduct, videoUrl: '', videoThumbnail: '' })}
                    className="text-[10px] text-red-600 hover:text-red-700 font-bold uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Clear Video & Poster
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 bg-stone-50/90 rounded-lg border border-stone-200">
                {/* Left Column: Upload or Link Inputs (8 cols) */}
                <div className="md:col-span-8 space-y-3">
                  {/* Tab toggle: Direct Upload vs Instagram / URL */}
                  <div className="flex gap-2 p-1 bg-stone-200/70 rounded-md w-fit">
                    <button
                      type="button"
                      onClick={() => setVideoInputTab('upload')}
                      className={`px-3 py-1 text-xs font-bold rounded transition-all cursor-pointer ${
                        videoInputTab === 'upload' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Upload Video File (.mp4)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoInputTab('url')}
                      className={`px-3 py-1 text-xs font-bold rounded transition-all cursor-pointer ${
                        videoInputTab === 'url' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Instagram Reel / Video URL
                    </button>
                  </div>

                  {videoInputTab === 'upload' ? (
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider flex items-center justify-between">
                        <span>Choose Video File (.mp4, .webm, .mov)</span>
                        {uploadingVideo && <span className="text-[#8c6239] font-bold animate-pulse">⏳ Uploading video... please wait</span>}
                      </label>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        disabled={uploadingVideo}
                        onChange={async (e) => {
                          const file = e.target.files[0];
                          if (file) {
                            const url = await handleVideoUpload(file);
                            if (url) {
                              setNewProduct({ ...newProduct, videoUrl: url });
                            }
                          }
                        }}
                        className="w-full text-xs text-stone-600 border border-stone-200 rounded p-2 bg-white cursor-pointer focus:outline-none file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[10px] file:font-bold file:uppercase file:bg-stone-900 file:text-white hover:file:bg-[#8c6239] file:cursor-pointer"
                      />
                      <p className="text-[9px] text-[#8c6239] font-medium">
                        ✨ Best Quality: Shoot or export in vertical (9:16) .mp4 format. Yeh video website par scroll karne par bina kisi Instagram branding ya likes ke automatic inline play hogi!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                        Instagram Reel / Video URL
                      </label>
                      <input
                        type="url"
                        value={newProduct.videoUrl || ''}
                        onChange={(e) => setNewProduct({ ...newProduct, videoUrl: e.target.value.trim() })}
                        placeholder="e.g. https://www.instagram.com/reel/C8XYZ123/ or https://.../video.mp4"
                        className="w-full bg-white border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                      />
                      <p className="text-[9px] text-stone-400">
                        Instagram Reel ya direct video link paste karein. (Cleanest inline auto-play bina kisi Insta chrome ke liye upar &quot;Upload Video File&quot; tab use karein).
                      </p>
                    </div>
                  )}

                  {/* Video Poster Thumbnail Upload */}
                  <div className="pt-2 border-t border-stone-200/60 space-y-2">
                    <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider flex items-center justify-between">
                      <span>Video Poster Thumbnail (Shown on card before user taps play)</span>
                      {uploading && <span className="text-[#8c6239] font-bold text-[9px] animate-pulse">Uploading thumbnail...</span>}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading}
                          onChange={async (e) => {
                            const file = e.target.files[0];
                            if (file) {
                              const url = await handleImageUpload(file, 'videos/thumbnails');
                              if (url) {
                                setNewProduct({ ...newProduct, videoThumbnail: url });
                              }
                            }
                          }}
                          className="w-full text-xs text-stone-600 border border-stone-200 rounded p-1.5 bg-white cursor-pointer focus:outline-none file:mr-2 file:py-0.5 file:px-2 file:rounded file:border-0 file:text-[9px] file:font-bold file:uppercase file:bg-stone-100 file:text-stone-700 hover:file:bg-stone-200 file:cursor-pointer"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newProduct.videoThumbnail || ''}
                          onChange={(e) => setNewProduct({ ...newProduct, videoThumbnail: e.target.value.trim() })}
                          placeholder="Or paste thumbnail image URL..."
                          className="flex-1 bg-white border border-stone-200 rounded p-1.5 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                        />
                        {newProduct.videoThumbnail && (
                          <button
                            type="button"
                            onClick={() => setNewProduct({ ...newProduct, videoThumbnail: '' })}
                            className="px-2 text-xs text-red-500 hover:text-red-700 cursor-pointer"
                            title="Remove thumbnail"
                          >
                            &times;
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Vertical 9:16 Preview (4 cols) */}
                <div className="md:col-span-4 flex flex-col items-center justify-center p-2.5 bg-white rounded-md border border-stone-200/80 min-h-[220px]">
                  {newProduct.videoUrl || newProduct.videoThumbnail ? (
                    <div className="relative w-28 aspect-[9/16] rounded-lg overflow-hidden border border-stone-300 shadow-md bg-stone-900 flex items-center justify-center group">
                      {newProduct.videoThumbnail ? (
                        <img
                          src={newProduct.videoThumbnail}
                          alt="Video Thumbnail"
                          className="w-full h-full object-cover"
                        />
                      ) : newProduct.videoUrl && newProduct.videoUrl.endsWith('.mp4') ? (
                        <video
                          src={newProduct.videoUrl}
                          className="w-full h-full object-cover"
                          muted
                          playsInline
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-stone-400 bg-stone-900">
                          <span className="text-xl mb-1">🎬</span>
                          <span className="text-[8px] font-bold uppercase tracking-wider text-stone-300">
                            {newProduct.videoUrl?.includes('instagram.com') ? 'Instagram Reel' : 'Video Configured'}
                          </span>
                        </div>
                      )}

                      {/* Play Badge Overlay */}
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full bg-white/95 text-[#8c6239] flex items-center justify-center shadow-lg transform group-hover:scale-110 transition-transform">
                          <span className="text-xs ml-0.5">▶</span>
                        </div>
                      </div>

                      <span className="absolute bottom-1 inset-x-1 bg-black/75 text-white text-[7px] font-bold uppercase tracking-wider py-0.5 text-center rounded">
                        Vertical 9:16 Preview
                      </span>
                    </div>
                  ) : (
                    <div className="text-center p-4 text-stone-400 space-y-1.5">
                      <div className="w-10 h-10 mx-auto rounded-full bg-stone-100 flex items-center justify-center text-stone-400 text-lg">
                        📱
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">No Video Added</div>
                      <p className="text-[9px] text-stone-400 max-w-[130px] mx-auto">
                        Upload a video or enter Reel URL to see 9:16 vertical preview.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {newProduct.productType === 'regular' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-stone-100 pt-4">
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                3ml Base Cost (Rs.)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 100"
                  value={newProduct.baseCost3ml ?? ''}
                  onChange={e => setNewProduct({ ...newProduct, baseCost3ml: e.target.value })}
                  className="mt-1 w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none normal-case font-normal"
                />
              </label>
              <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                6ml Base Cost (Rs.)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 156"
                  value={newProduct.baseCost6ml ?? ''}
                  onChange={e => setNewProduct({ ...newProduct, baseCost6ml: e.target.value })}
                  className="mt-1 w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none normal-case font-normal"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-stone-100 pt-4">
            <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider">
              Inspired By (e.g. Creed Aventus, Tom Ford, etc.)
              <input
                type="text"
                placeholder="e.g. Creed Aventus"
                value={newProduct.inspiredBy ?? ''}
                onChange={e => setNewProduct({ ...newProduct, inspiredBy: e.target.value })}
                className="mt-1 w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none normal-case font-normal"
              />
            </label>
          </div>

          {/* 🔍 GOOGLE SEARCH & SEO INDEXING CONFIGURATION */}
          <div className="border-t border-stone-100 pt-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                🌐 Google Search Indexing & Meta Preview
              </span>
              {newProduct.inspiredBy?.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const inspired = newProduct.inspiredBy.trim();
                    const name = newProduct.name?.trim() || 'Fragrance';
                    const isPerfume = newProduct.productType === 'perfume';
                    const suggestedTitle = isPerfume
                      ? `${name} - Best ${inspired} Alternative & Luxury Perfume in India | Maaz Oud`
                      : `${name} - Best ${inspired} Alternative & Clone in India | Maaz Oud`;
                    const suggestedDesc = isPerfume
                      ? `Looking for the best ${inspired} alternative in India? ${name} by Maaz Oud is a high-concentration luxury perfume spray with authentic notes and beast-mode projection at an affordable price.`
                      : `Looking for the best ${inspired} clone in India? ${name} by Maaz Oud offers 100% pure, long-lasting luxury perfume oil capturing authentic notes at an affordable price.`;
                    setNewProduct(prev => ({
                      ...prev,
                      seoTitle: suggestedTitle,
                      seoDescription: suggestedDesc
                    }));
                  }}
                  className="text-[10px] font-bold text-[#8c6239] hover:underline cursor-pointer flex items-center gap-1 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 px-2 py-0.5 rounded transition-all"
                  title="Generate high-ranking title & description based on Inspired By"
                >
                  ✨ Auto-Suggest Inspired Indexing Sentence
                </button>
              )}
            </div>

            <p className="text-[11px] text-stone-500">
              Customize how this product ranks and displays when searched on Google. E.g. when someone searches <em>"{newProduct.inspiredBy || 'Creed Aventus'}"</em>, use this sentence to rank on top.
            </p>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                    Google Indexing Title / Sentence
                  </label>
                  <span className={`text-[10px] font-mono ${(newProduct.seoTitle?.length || 0) > 65 ? 'text-amber-600 font-bold' : 'text-stone-400'}`}>
                    {newProduct.seoTitle?.length || 0} / 60 chars
                  </span>
                </div>
                <input
                  type="text"
                  placeholder={newProduct.inspiredBy?.trim() 
                    ? `e.g. ${newProduct.name || 'Avenue'} - Best ${newProduct.inspiredBy} Alternative & ${newProduct.productType === 'perfume' ? 'Luxury Perfume' : 'Clone'} in India | Maaz Oud`
                    : `e.g. ${newProduct.name || 'White Oud'} - Best Long Lasting ${newProduct.productType === 'perfume' ? 'Luxury Perfume & EDP Spray' : 'Attar & Luxury Perfume Oil'} in India | Maaz Oud`
                  }
                  value={newProduct.seoTitle ?? ''}
                  onChange={e => setNewProduct({ ...newProduct, seoTitle: e.target.value })}
                  className="w-full bg-stone-50 border border-stone-200 rounded p-2.5 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-medium"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                    Google Search Meta Description
                  </label>
                  <span className={`text-[10px] font-mono ${(newProduct.seoDescription?.length || 0) > 160 ? 'text-amber-600 font-bold' : 'text-stone-400'}`}>
                    {newProduct.seoDescription?.length || 0} / 160 chars
                  </span>
                </div>
                <textarea
                  rows={2}
                  placeholder={newProduct.inspiredBy?.trim()
                    ? `e.g. Looking for the best ${newProduct.inspiredBy} alternative in India? ${newProduct.name || 'Avenue'} by Maaz Oud offers long-lasting luxury ${newProduct.productType === 'perfume' ? 'perfume spray with beast-mode projection' : 'perfume oil'} at the best price.`
                    : `e.g. Buy pure, long-lasting luxury ${newProduct.productType === 'perfume' ? 'perfume spray' : 'attar'} online in India.`
                  }
                  value={newProduct.seoDescription ?? ''}
                  onChange={e => setNewProduct({ ...newProduct, seoDescription: e.target.value })}
                  className="w-full bg-stone-50 border border-stone-200 rounded p-2.5 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                />
              </div>

              {/* Live Google Search Card Preview */}
              <div className="bg-stone-50/90 border border-stone-200 rounded-lg p-3 text-left">
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1.5">
                  Live Google Search Snippet Preview:
                </span>
                <div className="font-sans space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#202124]">
                    <span className="w-4 h-4 rounded-full bg-amber-800 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                      M
                    </span>
                    <span className="text-stone-700 font-medium truncate">https://www.maazoud.in</span>
                    <span className="text-stone-400">&rsaquo; product &rsaquo; {(newProduct.name || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-')}</span>
                  </div>
                  <h4 className="text-[14px] font-normal text-[#1a0dab] hover:underline cursor-pointer leading-snug line-clamp-1">
                    {newProduct.seoTitle?.trim() || (newProduct.inspiredBy?.trim() 
                      ? `${newProduct.name || 'Product'} - Best ${newProduct.inspiredBy.trim()} Alternative & ${newProduct.productType === 'perfume' ? 'Luxury Perfume' : 'Clone'} in India | Maaz Oud`
                      : `${newProduct.name || 'Product Name'} | Best Long Lasting ${newProduct.productType === 'perfume' ? 'Luxury Perfume & EDP Spray' : 'Attar & Perfume Oil'} | Maaz Oud`
                    )}
                  </h4>
                  <p className="text-[12px] text-[#4d5156] leading-relaxed line-clamp-2">
                    {newProduct.seoDescription?.trim() || (newProduct.inspiredBy?.trim()
                      ? `Looking for the best ${newProduct.inspiredBy.trim()} ${newProduct.productType === 'perfume' ? 'alternative' : 'clone'} in India? ${newProduct.name || 'This fragrance'} by Maaz Oud offers long-lasting ${newProduct.productType === 'perfume' ? 'luxury perfume spray with beast-mode projection' : 'alcohol-free luxury perfume oil with authentic notes'} at the best price.`
                      : (newProduct.description?.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').trim().slice(0, 150) || (newProduct.productType === 'perfume' ? `Buy ${newProduct.name || 'product'} luxury perfume spray online at Maaz Oud. Long-lasting, high concentration fragrance in India.` : `Buy ${newProduct.name || 'product'} attar online at Maaz Oud. 100% pure, alcohol-free luxury perfume oil in India.`))
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* PERFUME PRODUCT CONFIGURATION */}
          {newProduct.productType === 'perfume' && (
            <div className="border-t border-stone-100 pt-4 space-y-4">
              <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-4">
                <span className="text-[11px] font-bold text-purple-900 uppercase tracking-wider block mb-1">
                  Perfume Bottle Sizes (Select Active Quantities)
                </span>
                <p className="text-[11px] text-purple-700 mb-3">
                  Select which size variants to enable. Only the sizes turned <strong>ON</strong> will show pricing, cost, stock fields, and appear on the customer storefront.
                </p>
                <div className="flex flex-wrap gap-3">
                  {['10ml', '20ml', '50ml'].map((sz) => {
                    const isChecked = Boolean(newProduct.perfumeSizes?.[sz]);
                    return (
                      <label
                        key={sz}
                        className={`flex items-center gap-2.5 px-4 py-2 rounded-md border text-xs font-bold cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-purple-900 text-white border-purple-900 shadow-xs'
                            : 'bg-white text-stone-700 border-stone-300 hover:border-purple-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const updated = { ...(newProduct.perfumeSizes || {}), [sz]: e.target.checked };
                            setNewProduct({ ...newProduct, perfumeSizes: updated });
                          }}
                          className="accent-purple-500 cursor-pointer w-4 h-4"
                        />
                        <span>{sz} Perfume Spray</span>
                      </label>
                    );
                  })}
                </div>
                {!newProduct.perfumeSizes?.['10ml'] && !newProduct.perfumeSizes?.['20ml'] && !newProduct.perfumeSizes?.['50ml'] && (
                  <p className="text-xs text-red-600 font-bold mt-2">
                    ⚠ Please enable at least one bottle size (e.g. 50ml) for this perfume.
                  </p>
                )}
              </div>

              {/* Dynamic fields for each enabled size */}
              {['10ml', '20ml', '50ml'].map((sz) => {
                if (!newProduct.perfumeSizes?.[sz]) return null;
                const baseCostKey = `baseCost${sz}`;
                const priceOrigKey = `price${sz}Orig`;
                const priceOfferKey = `price${sz}Offer`;
                const stockKey = `stock${sz}`;
                const oosKey = `isOutOfStock${sz}`;

                return (
                  <div key={sz} className="p-4 bg-white rounded-lg border-2 border-purple-200/80 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-purple-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                        <span className="text-xs font-bold uppercase tracking-wider text-purple-950">
                          {sz} Perfume Variant Details
                        </span>
                      </div>
                      <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                        Active in Storefront
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                          Base Cost (Rs.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="e.g. 150"
                          value={newProduct[baseCostKey] ?? ''}
                          onChange={e => setNewProduct({ ...newProduct, [baseCostKey]: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                          Original Price (Rs.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="e.g. 499"
                          value={newProduct[priceOrigKey] ?? ''}
                          onChange={e => setNewProduct({ ...newProduct, [priceOrigKey]: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                          Offer Price * (Rs.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          required={newProduct.productType === 'perfume' && Boolean(newProduct.perfumeSizes?.[sz])}
                          placeholder="e.g. 399"
                          value={newProduct[priceOfferKey] ?? ''}
                          onChange={e => setNewProduct({ ...newProduct, [priceOfferKey]: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none font-bold text-purple-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                          Pieces Left (Stock)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="Blank for unlimited"
                          value={newProduct[stockKey] ?? ''}
                          onChange={e => {
                            const val = e.target.value;
                            setNewProduct({
                              ...newProduct,
                              [stockKey]: val,
                              ...(val !== '' ? { [oosKey]: Number(val) === 0 } : {})
                            });
                          }}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-purple-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer pt-1 bg-stone-50 p-2 rounded border border-stone-200 hover:border-red-400">
                      <input
                        type="checkbox"
                        checked={Boolean(newProduct[oosKey])}
                        onChange={e => setNewProduct({ ...newProduct, [oosKey]: e.target.checked })}
                        className="accent-red-600 cursor-pointer"
                      />
                      <span className={newProduct[oosKey] ? "text-red-600 font-bold" : "text-stone-700 font-semibold"}>
                        Mark {sz} Out of Stock
                      </span>
                    </label>
                  </div>
                );
              })}

              <div className="pt-2">
                <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer bg-stone-50 p-3 rounded border border-stone-200 hover:border-red-400">
                  <input
                    type="checkbox"
                    checked={newProduct.isOutOfStock}
                    onChange={(e) => setNewProduct({ ...newProduct, isOutOfStock: e.target.checked })}
                    className="accent-red-600 cursor-pointer"
                  />
                  <span className={newProduct.isOutOfStock ? "text-red-600 font-bold" : "font-bold text-stone-800"}>
                    Entire Perfume Product Out of Stock (Disables all sizes on storefront)
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* REGULAR / COMBO PRICING & STOCK */}
          {newProduct.productType !== 'perfume' && (
            <>
              <div className="border-t border-stone-100 pt-4 space-y-3">
                <span className="text-[10px] font-bold text-stone-700 uppercase tracking-wider block">Pricing details</span>
                {newProduct.productType === 'combo' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">Orig Price (Rs.)</label>
                        <input
                          type="number"
                          placeholder="e.g. 700"
                          value={newProduct.comboOrigPrice}
                          onChange={e => setNewProduct({ ...newProduct, comboOrigPrice: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">Combo Price * (Rs.)</label>
                        <input
                          type="number"
                          required
                          placeholder="e.g. 540"
                          value={newProduct.comboPrice}
                          onChange={e => setNewProduct({ ...newProduct, comboPrice: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">
                          Combo Base Size
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 1ml (default: 3ml)"
                          value={newProduct.comboBaseSize ?? ''}
                          onChange={e => setNewProduct({ ...newProduct, comboBaseSize: e.target.value })}
                          className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-medium"
                        />
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {['1ml', '2ml', '3ml', '6ml', '10ml'].map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setNewProduct({ ...newProduct, comboBaseSize: sz })}
                              className={`px-2 py-0.5 text-[10px] font-bold rounded border transition-colors cursor-pointer ${
                                (newProduct.comboBaseSize || '').trim().toLowerCase() === sz
                                  ? 'bg-[#8c6239] text-white border-[#8c6239]'
                                  : 'bg-stone-100 text-stone-600 border-stone-200 hover:border-[#8c6239]'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">Combo Includes</label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {newProduct.comboItems.map((item, index) => (
                          <select
                            key={index}
                            value={item}
                            onChange={(e) => {
                              const updatedItems = [...newProduct.comboItems];
                              updatedItems[index] = e.target.value;
                              setNewProduct({ ...newProduct, comboItems: updatedItems });
                            }}
                            className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                          >
                            <option value="">Select Attar</option>
                            {products.filter(p => !isComboProduct(p)).map(p => (
                              <option key={p.id} value={p.name}>{p.name}</option>
                            ))}
                            {item && !products.some(p => p.name === item) && (
                              <option value={item}>{item}</option>
                            )}
                          </select>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">3ml Original Price (Rs.)</label>
                      <input
                        type="number"
                        placeholder="e.g. 150"
                        value={newProduct.price3mlOrig}
                        onChange={e => setNewProduct({ ...newProduct, price3mlOrig: e.target.value })}
                        className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">3ml Offer Price * (Rs.)</label>
                      <input
                        type="number"
                        required
                        placeholder="e.g. 120"
                        value={newProduct.price3mlOffer}
                        onChange={e => setNewProduct({ ...newProduct, price3mlOffer: e.target.value })}
                        className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">6ml Original Price (Rs.)</label>
                      <input
                        type="number"
                        placeholder="e.g. 270"
                        value={newProduct.price6mlOrig}
                        onChange={e => setNewProduct({ ...newProduct, price6mlOrig: e.target.value })}
                        className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1">6ml Offer Price * (Rs.)</label>
                      <input
                        type="number"
                        required
                        placeholder="e.g. 216"
                        value={newProduct.price6mlOffer}
                        onChange={e => setNewProduct({ ...newProduct, price6mlOffer: e.target.value })}
                        className="w-full bg-stone-50 border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-stone-100 pt-4 space-y-3">
                <span className="text-[10px] font-bold text-stone-700 uppercase tracking-wider block">
                  Stock Availability & Quantities
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-stone-700">
                    3ml pieces left
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newProduct.stock3ml}
                      onChange={(e) => {
                        const value = e.target.value;
                        setNewProduct({
                          ...newProduct,
                          stock3ml: value,
                          ...(value !== '' ? { isOutOfStock3ml: Number(value) === 0 } : {})
                        });
                      }}
                      placeholder="Leave blank for unlimited / untracked"
                      className="mt-1 w-full bg-white border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-medium text-stone-700">
                    6ml pieces left
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newProduct.stock6ml}
                      onChange={(e) => {
                        const value = e.target.value;
                        setNewProduct({
                          ...newProduct,
                          stock6ml: value,
                          ...(value !== '' ? { isOutOfStock6ml: Number(value) === 0 } : {})
                        });
                      }}
                      placeholder="Leave blank for unlimited / untracked"
                      className="mt-1 w-full bg-white border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-stone-50 border border-stone-200 rounded">
                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer bg-white p-2.5 rounded border border-stone-200 hover:border-red-400">
                    <input
                      type="checkbox"
                      checked={newProduct.isOutOfStock}
                      onChange={(e) => setNewProduct({ ...newProduct, isOutOfStock: e.target.checked })}
                      className="accent-red-600 cursor-pointer"
                    />
                    <span className={newProduct.isOutOfStock ? "text-red-600 font-bold" : ""}>
                      Entire Product Out of Stock
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer bg-white p-2.5 rounded border border-stone-200 hover:border-orange-400">
                    <input
                      type="checkbox"
                      checked={newProduct.isOutOfStock3ml}
                      onChange={(e) => setNewProduct({ ...newProduct, isOutOfStock3ml: e.target.checked })}
                      className="accent-orange-600 cursor-pointer"
                    />
                    <span className={newProduct.isOutOfStock3ml ? "text-orange-600 font-bold" : ""}>
                      3ml Variant Out of Stock
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer bg-white p-2.5 rounded border border-stone-200 hover:border-amber-400">
                    <input
                      type="checkbox"
                      checked={newProduct.isOutOfStock6ml}
                      onChange={(e) => setNewProduct({ ...newProduct, isOutOfStock6ml: e.target.checked })}
                      className="accent-amber-600 cursor-pointer"
                    />
                    <span className={newProduct.isOutOfStock6ml ? "text-amber-600 font-bold" : ""}>
                      6ml Variant Out of Stock
                    </span>
                  </label>
                </div>
              </div>
            </>
          )}

          <div className="border-t border-stone-100 pt-4 space-y-1.5">
            <label className="block text-[10px] font-bold text-stone-700 uppercase tracking-wider">Product Rich Description *</label>
            <Editor
              value={typeof newProduct.description === 'string' ? newProduct.description : ''}
              onChange={(val) => {
                const text = typeof val === 'string' ? val : (val?.target?.value || '');
                setNewProduct({ ...newProduct, description: text });
              }}
            />
          </div>

          {/* CUSTOM PRODUCT FAQS */}
          <div className="border-t border-stone-200 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                  ❓ Custom Product FAQs (Optional)
                </span>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Add custom questions & answers for this product. If left empty, default smart FAQs (Perfume / Oud / Attar) will show automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const currentFaqs = Array.isArray(newProduct.faqs) ? newProduct.faqs : [];
                  setNewProduct({
                    ...newProduct,
                    faqs: [...currentFaqs, { question: '', answer: '' }]
                  });
                }}
                className="text-[10px] font-bold text-[#8c6239] hover:underline cursor-pointer flex items-center gap-1 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 px-2.5 py-1 rounded transition-all shrink-0"
              >
                <FiPlus size={12} /> Add FAQ Item
              </button>
            </div>

            {Array.isArray(newProduct.faqs) && newProduct.faqs.length > 0 ? (
              <div className="space-y-3">
                {newProduct.faqs.map((faq, index) => (
                  <div key={index} className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-2 relative">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-stone-200/70 px-2 py-0.5 rounded">
                        FAQ #{index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = [...newProduct.faqs];
                          updated.splice(index, 1);
                          setNewProduct({ ...newProduct, faqs: updated });
                        }}
                        className="text-stone-400 hover:text-red-600 transition-colors cursor-pointer p-1"
                        title="Remove FAQ"
                      >
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                    <div>
                      <input
                        type="text"
                        placeholder="e.g. How does this fragrance perform in hot weather?"
                        value={faq.question || ''}
                        onChange={(e) => {
                          const updated = [...newProduct.faqs];
                          updated[index] = { ...updated[index], question: e.target.value };
                          setNewProduct({ ...newProduct, faqs: updated });
                        }}
                        className="w-full bg-white border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none font-medium"
                      />
                    </div>
                    <div>
                      <textarea
                        rows={2}
                        placeholder="e.g. It performs exceptionally well, offering 8-10 hours of freshness with clean sillage."
                        value={faq.answer || ''}
                        onChange={(e) => {
                          const updated = [...newProduct.faqs];
                          updated[index] = { ...updated[index], answer: e.target.value };
                          setNewProduct({ ...newProduct, faqs: updated });
                        }}
                        className="w-full bg-white border border-stone-200 rounded p-2 text-xs focus:ring-1 focus:ring-[#8c6239] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-stone-50/70 border border-dashed border-stone-300 rounded-lg p-3.5 text-center">
                <p className="text-[11px] text-stone-500">
                  No custom FAQs added. This product will show the <strong>smart default FAQs</strong> ({newProduct.productType === 'perfume' ? 'Perfume Spray' : 'Oud & Attar'}).
                </p>
              </div>
            )}
          </div>

              {/* Sticky Action Footer */}
              <div className="border-t border-stone-200 pt-4 flex items-center justify-end gap-3 sticky bottom-0 bg-white/95 backdrop-blur-xs py-3 -mb-6 -mx-6 px-6 shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider rounded border border-stone-300 text-stone-600 hover:bg-stone-100 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="bg-[#8c6239] hover:bg-stone-900 text-white px-6 py-2.5 text-xs font-bold uppercase tracking-wider rounded transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {savingProduct && <span className="inline-block animate-spin">⏳</span>}
                  {editingProduct
                    ? (savingProduct ? "Updating..." : "Update Product")
                    : (savingProduct ? "Saving..." : "Save Product")
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white border border-stone-200 rounded-md shadow-sm overflow-x-auto">
        {products.length > 0 ? (
          <table className="w-full text-left text-xs border-collapse min-w-[750px]">
            <thead>
              <tr className="bg-stone-100 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-bold">
                <th className="p-4 w-20 text-center">Seq #</th>
                <th className="p-4">Product Info</th>
                <th className="p-4">Category</th>
                <th className="p-4">3ml Offer / Orig</th>
                <th className="p-4">6ml Offer / Orig</th>
                <th className="p-4">Stock Status</th>
                <th className="p-4">Rating Stats</th>
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((prod) => (
                <tr key={prod.id} className="border-b border-stone-200 hover:bg-stone-50/50 transition-colors">
                  <td className="p-4 text-center">
                    <SequenceCell
                      product={prod}
                      onUpdateSequence={handleUpdateSequenceOrder}
                    />
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="relative w-9 h-11 border border-stone-200 rounded overflow-hidden shrink-0 bg-white">
                        <img src={prod.image} className="w-full h-full object-cover" alt="" />
                        {prod.images && prod.images.length > 1 && (
                          <span className="absolute bottom-0 right-0 bg-black/75 text-white font-mono text-[7px] px-1 font-bold">
                            +{prod.images.length}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="font-bold text-stone-900 block">{prod.name}</span>
                        <span className="text-[10px] text-stone-400 font-mono block">{prod.id}</span>
                        <span className="text-[9px] uppercase font-semibold text-[#8c6239] mt-0.5 block">
                          {isPerfumeProduct(prod) ? (
                            <span className="text-purple-700 font-bold">Perfume (Spray)</span>
                          ) : isComboProduct(prod) ? (
                            `Combo Product${extractComboBaseSize(prod.description, prod.base_size || '') ? ` (${extractComboBaseSize(prod.description, prod.base_size || '')})` : ''}`
                          ) : (
                            'Regular Attar'
                          )}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    {Array.isArray(prod.category) && prod.category.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {prod.category.map(catId => (
                          <span key={catId} className="px-2 py-0.5 bg-stone-100 text-stone-700 text-[9px] rounded uppercase font-semibold border border-stone-200">
                            {catId}
                          </span>
                        ))}
                      </div>
                    ) : (!Array.isArray(prod.category) && prod.category) ? (
                      <span className="px-2 py-0.5 bg-stone-100 text-stone-700 text-[10px] rounded uppercase font-semibold border border-stone-200">
                        {prod.category}
                      </span>
                    ) : (
                      <span className="text-red-500 text-[10px] font-bold uppercase italic">Unlinked</span>
                    )}
                  </td>
                  {isPerfumeProduct(prod) ? (
                    <td className="p-4" colSpan={2}>
                      <div className="flex flex-wrap gap-2">
                        {getAvailableSizes(prod).map(sz => {
                          const p = getSizePrice(prod, sz);
                          const orig = prod[`price${sz}orig`];
                          return (
                            <div key={sz} className="bg-purple-50 border border-purple-200 rounded px-2.5 py-1 text-center">
                              <span className="text-[10px] font-bold text-purple-900 block">{sz}</span>
                              <span className="font-bold text-stone-900 text-xs">Rs. {p}</span>
                              {orig && Number(orig) > Number(p) && (
                                <span className="text-[9px] text-stone-400 line-through block">Rs. {orig}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  ) : (
                    <>
                      <td className="p-4">
                        <span className="font-bold text-stone-900 block">Rs. {prod.price3mloffer}</span>
                        <span className="text-[10px] text-stone-400 line-through">Rs. {prod.price3mlorig}</span>
                      </td>
                      <td className="p-4">
                        <span className="font-bold text-stone-900 block">Rs. {prod.price6mloffer}</span>
                        <span className="text-[10px] text-stone-400 line-through">Rs. {prod.price6mlorig}</span>
                      </td>
                    </>
                  )}
                  <td className="p-4">
                    <div className="space-y-1 min-w-32">
                      <button
                        type="button"
                        onClick={() => handleToggleStock(prod, 'overall')}
                        className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider block w-full text-center transition-all cursor-pointer ${
                          (prod.is_out_of_stock || prod.in_stock === false)
                            ? "bg-red-100 text-red-700 border border-red-200 hover:bg-red-200"
                            : "bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200"
                        }`}
                        title="Click to toggle overall product stock"
                      >
                        {(prod.is_out_of_stock || prod.in_stock === false) ? "Full OOS ✖" : "Overall In Stock ✓"}
                      </button>
                      {isPerfumeProduct(prod) ? (
                        <>
                          <div className="flex flex-wrap gap-1">
                            {getAvailableSizes(prod).map(sz => {
                              const isOos = isSizeOutOfStock(prod, sz);
                              return (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => handleToggleStock(prod, sz)}
                                  className={`flex-1 min-w-[42px] py-0.5 px-1 rounded text-[8px] font-bold uppercase transition-all cursor-pointer ${
                                    isOos
                                      ? "bg-purple-100 text-purple-900 border border-purple-300"
                                      : "bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200"
                                  }`}
                                  title={`Click to toggle ${sz} stock`}
                                >
                                  {sz}: {isOos ? "OOS" : "OK"}
                                </button>
                              );
                            })}
                          </div>
                          <div className="text-[9px] text-purple-700 font-bold text-center">
                            {getAvailableSizes(prod).map(sz => {
                              const st = getSizeStock(prod, sz);
                              return st != null ? `${sz}: ${st} left` : null;
                            }).filter(Boolean).join(' · ')}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleStock(prod, '3ml')}
                              className={`flex-1 py-0.5 px-1 rounded text-[8px] font-bold uppercase transition-all cursor-pointer ${
                                (prod.stock_3ml != null && Number(prod.stock_3ml) <= 0 || prod.is_out_of_stock_3ml || prod.in_stock_3ml === false || prod.is_out_of_stock || prod.in_stock === false)
                                  ? "bg-orange-100 text-orange-800 border border-orange-200"
                                  : "bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200"
                              }`}
                              title="Click to toggle 3ml stock"
                            >
                              3ml: {(prod.stock_3ml != null && Number(prod.stock_3ml) <= 0 || prod.is_out_of_stock_3ml || prod.in_stock_3ml === false || prod.is_out_of_stock || prod.in_stock === false) ? "OOS" : "OK"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStock(prod, '6ml')}
                              className={`flex-1 py-0.5 px-1 rounded text-[8px] font-bold uppercase transition-all cursor-pointer ${
                                (prod.stock_6ml != null && Number(prod.stock_6ml) <= 0 || prod.is_out_of_stock_6ml || prod.in_stock_6ml === false || prod.is_out_of_stock || prod.in_stock === false)
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : "bg-stone-100 text-stone-700 border border-stone-200 hover:bg-stone-200"
                              }`}
                              title="Click to toggle 6ml stock"
                            >
                              6ml: {(prod.stock_6ml != null && Number(prod.stock_6ml) <= 0 || prod.is_out_of_stock_6ml || prod.in_stock_6ml === false || prod.is_out_of_stock || prod.in_stock === false) ? "OOS" : "OK"}
                            </button>
                          </div>
                          {(prod.stock_3ml != null || prod.stock_6ml != null) && (
                            <div className="text-[9px] text-red-600 font-bold text-center">
                              {prod.stock_3ml != null && <span>3ml: {prod.stock_3ml} left</span>}
                              {prod.stock_3ml != null && prod.stock_6ml != null && <span> · </span>}
                              {prod.stock_6ml != null && <span>6ml: {prod.stock_6ml} left</span>}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5 text-stone-700">
                      <span className="font-bold">{parseFloat(prod.rating || 5.0).toFixed(1)}</span>
                      <span className="text-stone-400">({prod.ratingcount || 0})</span>
                    </div>
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => {
                          const prodType = getProductType(prod);
                          const availSizes = getAvailableSizes(prod);
                          const isPerf = prodType === 'perfume';
                          const perfumeSizes = {
                            '10ml': availSizes.includes('10ml') || Boolean(prod.price10mloffer),
                            '20ml': availSizes.includes('20ml') || Boolean(prod.price20mloffer),
                            '50ml': isPerf
                              ? (availSizes.includes('50ml') || Boolean(prod.price50mloffer) || (!availSizes.includes('10ml') && !availSizes.includes('20ml')))
                              : false
                          };

                          setEditingProduct(prod);
                          setNewProduct({
                            name: prod.name,
                            category: Array.isArray(prod.category) ? prod.category : (prod.category ? [prod.category] : []),
                            image: prod.image,
                            images: prod.images || [prod.image],
                            productType: prodType,
                            comboOrigPrice: String(prod.price3mlorig || ''),
                            comboPrice: String(prod.price3mloffer || ''),
                            comboBaseSize: extractComboBaseSize(prod.description, prod.base_size || ''),
                            comboItems: extractComboItems(prod.description),
                            price3mlOrig: String(prod.price3mlorig || ''),
                            price3mlOffer: String(prod.price3mloffer || ''),
                            price6mlOrig: String(prod.price6mlorig || ''),
                            price6mlOffer: String(prod.price6mloffer || ''),
                            baseCost3ml: prod.base_cost_3ml == null ? (prod.base_cost == null ? '' : String(prod.base_cost)) : String(prod.base_cost_3ml),
                            baseCost6ml: prod.base_cost_6ml == null ? (prod.base_cost == null ? '' : String(prod.base_cost)) : String(prod.base_cost_6ml),
                            perfumeSizes,
                            price10mlOrig: prod.price10mlorig == null ? '' : String(prod.price10mlorig),
                            price10mlOffer: prod.price10mloffer == null ? '' : String(prod.price10mloffer),
                            baseCost10ml: prod.base_cost_10ml == null ? '' : String(prod.base_cost_10ml),
                            stock10ml: prod.stock_10ml == null ? '' : String(prod.stock_10ml),
                            isOutOfStock10ml: prod.stock_10ml != null ? Number(prod.stock_10ml) <= 0 : Boolean(prod.is_out_of_stock_10ml || prod.in_stock_10ml === false),
                            price20mlOrig: prod.price20mlorig == null ? '' : String(prod.price20mlorig),
                            price20mlOffer: prod.price20mloffer == null ? '' : String(prod.price20mloffer),
                            baseCost20ml: prod.base_cost_20ml == null ? '' : String(prod.base_cost_20ml),
                            stock20ml: prod.stock_20ml == null ? '' : String(prod.stock_20ml),
                            isOutOfStock20ml: prod.stock_20ml != null ? Number(prod.stock_20ml) <= 0 : Boolean(prod.is_out_of_stock_20ml || prod.in_stock_20ml === false),
                            price50mlOrig: prod.price50mlorig == null ? '' : String(prod.price50mlorig),
                            price50mlOffer: prod.price50mloffer == null ? '' : String(prod.price50mloffer),
                            baseCost50ml: prod.base_cost_50ml == null ? '' : String(prod.base_cost_50ml),
                            stock50ml: prod.stock_50ml == null ? '' : String(prod.stock_50ml),
                            isOutOfStock50ml: prod.stock_50ml != null ? Number(prod.stock_50ml) <= 0 : Boolean(prod.is_out_of_stock_50ml || prod.in_stock_50ml === false),
                            inspiredBy: prod.inspired_by || '',
                            description: cleanProductDescription(prod.description || ''),
                            isOutOfStock: Boolean(prod.is_out_of_stock || prod.in_stock === false),
                            isOutOfStock3ml: prod.stock_3ml != null ? Number(prod.stock_3ml) <= 0 : Boolean(prod.is_out_of_stock_3ml || prod.in_stock_3ml === false),
                            isOutOfStock6ml: prod.stock_6ml != null ? Number(prod.stock_6ml) <= 0 : Boolean(prod.is_out_of_stock_6ml || prod.in_stock_6ml === false),
                            stock3ml: prod.stock_3ml == null ? '' : String(prod.stock_3ml),
                            stock6ml: prod.stock_6ml == null ? '' : String(prod.stock_6ml),
                            sequenceOrder: prod.sequence_order == null ? '' : String(prod.sequence_order),
                            seoTitle: prod.seo_title || '',
                            seoDescription: prod.seo_description || '',
                            videoUrl: prod.video_url || '',
                            videoThumbnail: prod.video_thumbnail || '',
                            faqs: Array.isArray(prod.faqs)
                              ? prod.faqs
                              : (typeof prod.faqs === 'string' && prod.faqs.trim()
                                  ? (() => { try { return JSON.parse(prod.faqs); } catch (e) { return []; } })()
                                  : [])
                          });
                          setShowProductForm(true);
                        }}
                        className="p-2 text-stone-400 hover:text-[#8c6239] transition-colors cursor-pointer"
                        title="Edit Product"
                      >
                        <FiEdit3 size={15} />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-2 text-stone-400 hover:text-red-650 transition-colors cursor-pointer"
                        title="Delete Product"
                      >
                        <FiTrash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-stone-450 p-8 text-center font-light">No products registered in database. Click Add Product to create one.</p>
        )}
      </div>
    </div>
  );
}
