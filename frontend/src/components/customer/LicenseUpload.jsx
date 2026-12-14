import { useEffect, useState } from 'react';
import { Field } from '../common/UI';

function PhotoField({ side, file, onChange, disabled }) {
  const [preview, setPreview] = useState('');
  const label = side === 'front' ? 'Mặt trước bằng lái' : 'Mặt sau bằng lái';
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="license-photo-field">
      <Field label={`${label} *`}>
        <input
          type="file" name={side === 'front' ? 'licenseFront' : 'licenseBack'}
          accept="image/jpeg,image/png,image/webp" capture="environment"
          required disabled={disabled}
          onChange={(event) => {
            if (!onChange(side, event.target.files?.[0] || null)) event.target.value = '';
          }}
        />
      </Field>
      {preview && <img className="license-preview" src={preview} alt={`${label} đã chọn`} />}
      {file && <p className="small-text muted license-file-name">{file.name}</p>}
    </div>
  );
}

export default function LicenseUpload({ front, back, onChange, disabled, error }) {
  return (
    <section className="license-upload" aria-labelledby="license-upload-title">
      <h2 id="license-upload-title">Bằng lái xe của người thuê</h2>
      <p>Thuê tự lái cần ảnh rõ mặt trước và mặt sau bằng lái. Bạn có thể chụp bằng điện thoại hoặc tải ảnh có sẵn.</p>
      <p className="small-text muted">JPG, PNG hoặc WebP, tối đa 5MB mỗi ảnh. Chụp đủ các góc, rõ chữ và không bị lóa. Ảnh chỉ hiển thị cho bạn và quản trị viên xử lý đơn.</p>
      <div className="license-photo-grid">
        <PhotoField side="front" file={front} onChange={onChange} disabled={disabled} />
        <PhotoField side="back" file={back} onChange={onChange} disabled={disabled} />
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}
