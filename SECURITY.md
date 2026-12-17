# Keamanan

## Temuan prototipe Sites

- Site lama menggunakan akses publik. HTML yang dikirim ke pengunjung memuat nama organisasi dan angka contoh agregat. Pengunjung dapat membaca angka tersebut. Sifat dan asal angka demo perlu diverifikasi oleh pemilik sebelum dipublikasikan ulang.
- Aplikasi demo menyimpan perubahan pada localStorage. Penyimpanan ini per origin dan profil browser, tanpa login aplikasi. Komputer yang memakai profil browser bersama juga dapat melihat data yang ditambahkan di profil tersebut.
- Pemindaian pola pada 40 blob Git unik tidak mendeteksi private key, token penyedia yang dipindai, JWT, URL koneksi Postgres berkredensial, atau tautan berbagi OneDrive/Google Drive. Ini adalah pemeriksaan sumber dan riwayat Git lokal. Audit tidak mencakup isi browser pengguna, pengaturan akses file eksternal, atau log akses penyedia.
- Tautan bukti mengikuti izin di penyedia asal. Jika tautan dibuat publik, izin Runtut tidak dapat membatasi akses di penyedia itu.

## Paket baru

Arsip ini berisi kode, konfigurasi, dokumentasi, dan tes sintetis. Fungsi Netlify memakai cookie HttpOnly yang berbeda untuk sesi Supabase dan Neon. Pada Neon, server mengambil JWT melalui sesi Neon Auth dan meneruskannya ke Data API. Token dan kode OTP tidak masuk ke respons JSON atau log fungsi. Mutasi memeriksa origin dan respons API data memakai `no-store`. Kedua penyedia memeriksa keanggotaan serta peran lewat kebijakan akses di Postgres. Simpan dari aplikasi memakai pemeriksaan revisi untuk mencegah penimpaan data terbaru.

Pemilik proyek database dapat mengakses data. Editor dapat mengubah seluruh data ruang kerja. Penghapusan keanggotaan memutus akses pada permintaan berikutnya. Pada Neon, OTP dapat membuat akun identitas baru jika pendaftaran email aktif. Akun memperoleh akses data hanya setelah pengelola menambahkan peran ke `runtut_members`. Saat keluar, Runtut menghapus cookie lokal dan mencoba menutup sesi di Neon Auth. Token yang sebelumnya telah disalin dapat tetap berlaku sampai kedaluwarsa sesuai kebijakan penyedia. Hosting, email, dan database memiliki aturan akses dan retensi masing-masing.

Audit dilakukan atas prototipe dan paket sumber. Tes API menggunakan respons simulasi. Uji kebijakan PostgreSQL, email, dan akses dua pengguna di hosting belum dijalankan di proyek produksi. Selesaikan pengujian itu sebelum memasukkan data operasional. Jika menemukan masalah keamanan, sampaikan ke pemilik instalasi tanpa menyertakan isi data atau token.
