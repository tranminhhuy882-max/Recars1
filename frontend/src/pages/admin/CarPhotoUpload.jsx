import { useEffect, useState } from 'react';
import { CAR_IMAGE_MAX_BYTES, CAR_GALLERY_MAX, CAR_IMAGE_TYPES } from '../../../../shared/carImages.mjs';
import { carImageUrl } from '../../services/api';
import './carPhotoUpload.css';

function Preview({ file, src, children }) {
  const [url, setUrl] = useState();
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return <div className="car-photo-preview"><img src={file ? url : carImageUrl(src)} alt="Ảnh xe xem trước" />{children}</div>;
}

export default function CarPhotoUpload({ existing, cover, gallery, retained, onCover, onGallery, onRetained }) {
  const [error, setError] = useState('');
  const select = (event, main) => {
    const files = [...event.target.files];
    event.target.value = '';
    if (!files.length) return;
    if (files.some((file) => !CAR_IMAGE_TYPES.includes(file.type) || !file.size || file.size > CAR_IMAGE_MAX_BYTES)) {
      setError('Chọn ảnh JPG, PNG hoặc WebP, tối đa 5MB mỗi ảnh.');
      return;
    }
    if (!main && retained.length + gallery.length + files.length > CAR_GALLERY_MAX) {
      setError('Chỉ chọn tối đa 8 ảnh bổ sung.');
      return;
    }
    setError('');
    if (main) onCover(files[0]); else onGallery([...gallery, ...files]);
  };
  return <section className="car-photo-upload">
    <h3>Ảnh xe</h3>
    <p>Chọn ảnh từ thiết bị. JPG, PNG hoặc WebP, tối đa 5MB/ảnh. Ảnh được lưu trên máy chủ.</p>
    <label>Ảnh chính {existing?.image ? '(chọn ảnh mới để thay)' : '*'}
      <input type="file" name="coverPhoto" accept="image/jpeg,image/png,image/webp" required={!existing?.image && !cover} onChange={(event) => select(event, true)} />
    </label>
    {(cover || existing?.image) && <Preview file={cover} src={existing?.image}>{cover && <small>{cover.name}</small>}</Preview>}
    <label>Ảnh bổ sung ({retained.length + gallery.length}/8)
      <input type="file" name="galleryPhotos" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => select(event, false)} />
    </label>
    <div className="car-photo-grid">
      {retained.map((src) => <Preview key={src} src={src}><button type="button" onClick={() => onRetained(retained.filter((item) => item !== src))}>Bỏ ảnh này</button></Preview>)}
      {gallery.map((file, index) => <Preview key={`${index}-${file.name}`} file={file}><small>{file.name}</small><button type="button" onClick={() => onGallery(gallery.filter((_, i) => i !== index))}>Bỏ ảnh này</button></Preview>)}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
