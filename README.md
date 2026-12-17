# Runtut Lebih Baik

Ruang kerja PDSA siap dikonfigurasi untuk satu tim per instalasi. Alurnya Target → Analisis → PDSA. Angka KPI, hasil Study, keputusan tiap ide, dan riwayat siklus tersimpan bersama. Setiap orang masuk dengan emailnya sendiri. Nama PIC pada target dan ide digunakan untuk penugasan.

Paket dimulai dengan ruang kerja kosong. Data demo lama di browser tidak dipindahkan secara otomatis.

| Pilihan instalasi | Panduan |
| --- | --- |
| **Supabase** (default) | Ikuti langkah 1 dan 2 di bawah. |
| **Neon** | Ikuti [Panduan instalasi Neon](neon/INSTALASI.md). Neon Auth dan Data API disiapkan lewat dashboard. |

Penyedia dipilih sekali per instalasi. Berpindah penyedia tidak memindahkan data, akun, atau izin secara otomatis.

## 1. Siapkan Supabase

1. Buat proyek Supabase baru khusus instalasi ini. Di **SQL Editor**, buka kueri baru, salin seluruh isi [supabase/setup.sql](supabase/setup.sql), lalu klik **Run**. Jalankan [supabase/test-access.sql](supabase/test-access.sql) di proyek uji untuk memeriksa aturan akses. Skrip uji memakai akun sintetis di dalam transaksi yang di-rollback.
2. Di **Authentication → Email Templates**, ubah template **Magic Link / OTP** agar email berisi kode, misalnya `<p>Kode masuk Runtut: {{ .Token }}</p>`. Aturan login paket memakai OTP enam digit. Nonaktifkan pendaftaran publik di pengaturan Authentication. Siapkan **Custom SMTP** untuk mengirim kode ke PIC di luar tim pemilik proyek Supabase.
3. Di **Authentication → Users**, buat akun lewat **Create user**, masukkan email anggota, dan konfirmasi akun dari dashboard. Jika form meminta kata sandi, buat kata sandi kuat acak, lalu biarkan PIC memakai kode email di Runtut. Salin **User UID**. Di **Table Editor → runtut_members**, tambah baris dengan UID tersebut. Pilih `editor` untuk PIC yang boleh mengubah data tim atau `viewer` untuk baca saja. Pemilik instalasi mengelola daftar ini di dashboard. Untuk mencabut akses, hapus baris keanggotaan.

## 2. Terbitkan di Netlify

1. Unzip paket. Unggah **isi** folder `Runtut-Lebih-Baik` ke repo Git yang baru. Di Netlify, pilih **Add new project → Import an existing project** dan pilih repo itu. Netlify membaca `netlify.toml` dan menerbitkan folder `dist` beserta fungsi login dan penyimpanan.
2. Tambahkan dua variabel di **Environment variables** dengan cakupan **Functions** atau semua cakupan jika pilihan cakupan tidak tersedia. `RUNTUT_PROVIDER` boleh dikosongkan atau diisi `supabase`.

   | Nama | Nilai |
   | --- | --- |
   | `SUPABASE_URL` | Project URL berbentuk `https://[project-ref].supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | Publishable key berbentuk `sb_publishable_…` |

   Ambil keduanya dari dashboard Supabase. Paket hanya memakai publishable key. URL database, database password, secret key, dan `service_role` tidak diperlukan.

3. Jalankan deploy ulang setelah mengisi variabel. Buka URL HTTPS Runtut, masukkan email anggota, lalu kode dari kotak masuk. Di akun Editor, coba buat target uji. Di perangkat kedua, masuk sebagai Viewer dan pastikan target terbaca serta tombol edit tidak tersedia.

Setelah sebuah repo template resmi tersedia, pemilik repo bisa menambahkan tombol *Deploy to Netlify* yang mengarah ke repo tersebut. Install melalui Git agar fungsi server ikut diterbitkan.

## 3. Gunakan bersama

- Setiap instalasi punya satu ruang kerja. Semua anggota yang diundang bisa membaca seluruh data ruang kerja. Editor dapat mengubah seluruh data, termasuk penghapusan melalui aplikasi. PIC adalah penugasan, bukan batas akses data. Gunakan instalasi dan proyek database berbeda bila tim perlu dipisahkan.
- Data terbaca saat masuk atau menekan **Muat ulang data**. Jika dua PIC mengubah data dari revisi yang sama, simpan kedua ditolak. Runtut memuat data terbaru dan meminta PIC membuka ulang formulir. Perubahan yang gagal disimpan perlu dimasukkan ulang. Sesi berlangsung paling lama satu jam, lalu pengguna masuk kembali.
- Simpan angka agregat. Untuk lampiran, pakai tautan HTTPS dari penyimpanan yang hanya bisa dibuka oleh tim yang berhak. Izin file diatur di penyedia asal. Link dan judul lampiran terlihat oleh semua anggota ruang kerja.
- Penyimpanan versi awal memakai satu dokumen per ruang kerja. API membatasi permintaan hingga 750 KB. Cocok untuk pilot tim kecil. Skema per entitas, sinkronisasi langsung, pemulihan konflik per formulir, log perubahan lengkap, dan izin per unit/PIC memerlukan pengembangan lanjutan.
- Saat tim mulai memakai data operasional, atur cadangan database dan lakukan uji pulih. Sebelum memakai data sensitif, validasi semua kontrol akses pada instalasi yang akan dipakai.

## Hosting lain

Netlify menjalankan `npm run build` untuk menyiapkan pustaka ekspor PowerPoint. Untuk hosting lain, jalankan `npm ci` dan `npm run build` sebelum menerbitkan folder `dist`, lalu sediakan fungsi HTTP yang setara pada `/api/runtut` di origin HTTPS yang sama.

Buka menu **Unduh** untuk membuat PowerPoint satu target atau semua target. Untuk satu target, kamu juga bisa memilih satu siklus dari pilihan yang tersedia. Ringkasan target dilanjutkan dengan analisis 5 Why atau diagram Fishbone dan tahap PDSA yang tercatat. Dokumen dibuat di browser dan bisa diedit di PowerPoint.

Rujukan [Supabase Auth OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless), [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp), dan [Netlify deploy](https://docs.netlify.com/deploy/create-deploys/).

## Pengujian

- `npm ci` lalu `npm test` menjalankan pengujian otomatis.
- `supabase/test-access.sql` memeriksa kebijakan database dan trigger revisi pada PostgreSQL Supabase.
- Uji penerimaan setelah deploy mencakup OTP lewat SMTP, Editor, Viewer, akun yang dicabut aksesnya, dan dua Editor yang menyimpan bersamaan. Pengujian integrasi penyedia ini dilakukan pada proyek instalasi sebelum mengimpor data kerja.
