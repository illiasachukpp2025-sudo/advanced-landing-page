# Modulon-lab8
Сервіс персоналізованого 3D-друку "Modulon"

## Tailwind CSS

Production-стилі Tailwind зібрані локально у `css/tailwind.css`; сторінка не завантажує браузерний CDN Tailwind.
Щоб перезібрати файл за допомогою Tailwind CLI 3.4.17, виконайте:

```powershell
tailwindcss -i css/tailwind.input.css -o css/tailwind.css -c tailwind.config.js --minify
```
