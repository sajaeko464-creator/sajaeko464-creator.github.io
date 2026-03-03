# Instruksi Mengganti Logo

## Cara 1: Menggunakan File Lokal

1. Simpan gambar logo "CUK-PRODEV" ke folder: `frontend/src/assets/logo.png`
2. Update file `frontend/src/pages/Home.jsx` pada baris import di bagian atas:
   ```javascript
   import logoImage from '../assets/logo.png';
   ```
3. Ganti src image menjadi:
   ```javascript
   <img 
     src={logoImage} 
     alt="CUK-PRODEV Logo" 
     style={styles.logo}
   />
   ```

## Cara 2: Menggunakan URL Online (Lebih Mudah)

1. Upload gambar logo ke hosting image seperti:
   - Imgur.com
   - ImgBB.com
   - Atau hosting lainnya

2. Copy URL gambar tersebut

3. Ganti URL di file `frontend/src/pages/Home.jsx`:
   ```javascript
   <img 
     src="PASTE_URL_GAMBAR_DISINI" 
     alt="CUK-PRODEV Logo" 
     style={styles.logo}
   />
   ```

## Contoh URL yang sudah saya siapkan:
Ganti `https://i.imgur.com/YourImageURL.png` dengan URL gambar Anda.

## Catatan:
- Logo akan otomatis responsive (max-width: 400px)
- Background putih sudah disesuaikan dengan logo
- Jika gambar tidak load, akan tersembunyi otomatis
