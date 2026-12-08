// Bundled fonts (offline, Vietnamese subsets included)
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/literata/400.css';
import '@fontsource/literata/400-italic.css';
import '@fontsource/literata/600.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/600.css';
import '@fontsource/noto-serif/400.css';
import '@fontsource/noto-serif/400-italic.css';
import '@fontsource/noto-serif/700.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/crimson-pro/400.css';
import '@fontsource/crimson-pro/400-italic.css';
import '@fontsource/crimson-pro/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/eb-garamond/600.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/merriweather/400.css';
import '@fontsource/merriweather/400-italic.css';
import '@fontsource/merriweather/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';

export const FONTS = [
  { id: 'Literata', label: 'Literata', kind: 'serif' },
  { id: 'Lora', label: 'Lora', kind: 'serif' },
  { id: 'Noto Serif', label: 'Noto Serif', kind: 'serif' },
  { id: 'EB Garamond', label: 'EB Garamond', kind: 'serif' },
  { id: 'Cormorant Garamond', label: 'Cormorant Garamond', kind: 'serif' },
  { id: 'Crimson Pro', label: 'Crimson Pro', kind: 'serif' },
  { id: 'Merriweather', label: 'Merriweather', kind: 'serif' },
  { id: 'Playfair Display', label: 'Playfair Display', kind: 'display' },
  { id: 'Be Vietnam Pro', label: 'Be Vietnam Pro', kind: 'sans' },
  { id: 'Inter', label: 'Inter', kind: 'sans' },
  { id: 'Nunito', label: 'Nunito', kind: 'sans' },
];

/** Font pairings by mood, each with a suggested palette. */
export const MOODS = [
  { id: 'classic', name: 'Cổ điển trang nhã', display: 'Cormorant Garamond', body: 'EB Garamond', theme: 'paper', blurb: 'Như một ấn bản bìa cứng in trên giấy dó.' },
  { id: 'modern', name: 'Hiện đại tối giản', display: 'Be Vietnam Pro', body: 'Literata', theme: 'ivory', blurb: 'Sạch, thoáng, tập trung vào chữ.' },
  { id: 'warm', name: 'Ấm áp gần gũi', display: 'Lora', body: 'Lora', theme: 'sepia', blurb: 'Một buổi chiều mưa bên tách trà.' },
  { id: 'fantasy', name: 'Huyền ảo fantasy', display: 'Playfair Display', body: 'Crimson Pro', theme: 'amethyst', blurb: 'Cho những thế giới phép thuật và kiếm hiệp.' },
  { id: 'night', name: 'Đêm khuya tĩnh lặng', display: 'Cormorant Garamond', body: 'Noto Serif', theme: 'midnight', blurb: 'Dịu mắt cho những trang đọc lúc nửa đêm.' },
];
