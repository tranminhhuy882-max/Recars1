import useHeroVideo from './useHeroVideo';

// Video gốc nằm trong cột riêng; điều khiển nằm dưới, không che video.
export default function HeroVideo() {
  const { videoRef, playing, ready, failed, toggle, onReady, onPlaying, onPause, onError } = useHeroVideo();
  return (
    <div className="hero-media">
      <div className="hero-image" aria-hidden="true">
        <img className="hero-video-poster" src="/videos/xe-chay-poster.jpg" alt="" fetchPriority="high" />
        {!failed && (
          <video
            ref={videoRef}
            className={`hero-video${ready ? ' is-ready' : ''}`}
            src="/videos/19927386-hd_2048_1080_30fps.mp4"
            poster="/videos/xe-chay-poster.jpg"
            muted loop playsInline preload="metadata"
            onLoadedData={onReady} onPlaying={onPlaying}
            onPause={onPause} onError={onError}
            disablePictureInPicture tabIndex={-1}
          />
        )}
      </div>
      <div className="hero-media-footer">
        {!failed && (
          <button
            type="button"
            className="hero-video-toggle"
            onClick={toggle}
            aria-label={playing ? 'Tạm dừng video' : 'Phát video'}
            title={playing ? 'Tạm dừng video' : 'Phát video'}
          >
            <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
