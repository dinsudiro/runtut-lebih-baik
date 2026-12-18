# Pasang Runtut dengan Neon

Panduan ini menggunakan dashboard Neon, GitHub, dan Netlify. Pakai proyek Neon baru khusus untuk satu ruang kerja. Untuk Data API, pilih Postgres 18 atau versi yang masih didukung di Neon Console.

## 1. Siapkan Neon

1. Di Neon Console, buka proyek dan pilih branch yang akan dipakai tim.
2. Buka **Postgres database → Data API**, aktifkan **Data API** dan pilih **Use Neon Auth**. Salin **Data API URL** yang berakhir dengan `/rest/v1`.
3. Buka **SQL Editor** pada branch dan database yang sama. Salin seluruh isi [setup.sql](setup.sql), lalu klik **Run**. Setelah selesai, kembali ke **Data API** dan klik **Refresh schema cache**.
4. Di **Auth**, salin **Auth URL** yang berakhir dengan `/auth`. Aktifkan masuk dengan email dan pastikan Email OTP tersedia untuk pengaturan atau pemulihan password. Untuk pemakaian tim, siapkan pengirim email di pengaturan Auth.

Gunakan [panduan Data API Neon](https://neon.com/docs/data-api/get-started) dan [panduan Email OTP](https://neon.com/docs/auth/guides/plugins/email-otp) jika letak menu berbeda.

## 2. Hubungkan ke Netlify

1. Unggah isi paket ke repo Git. Di Netlify, pilih **Add new project → Import an existing project** dan pilih repo itu. `netlify.toml` sudah mengatur folder web dan fungsi server.
2. Di **Environment variables**, isi tiga nilai dengan cakupan **Functions**, atau semua cakupan jika pilihan cakupan tidak tersedia.

   | Nama | Nilai |
   | --- | --- |
   | `RUNTUT_PROVIDER` | `neon` |
   | `NEON_AUTH_URL` | Auth URL dari langkah 1. Contoh bentuknya `https://ep-contoh.neonauth.<wilayah>.aws.neon.tech/neondb/auth`. |
   | `NEON_DATA_API_URL` | Data API URL dari langkah 1. Contoh bentuknya `https://ep-contoh.apirest.<wilayah>.aws.neon.tech/neondb/rest/v1`. |

3. Deploy ulang setelah menambah variabel. Salin URL HTTPS aplikasi, misalnya `https://runtut-tim.netlify.app`.
4. Di Neon **Auth → Configuration → Domains**, tambahkan URL tadi sebagai domain tepercaya. Sertakan `https://` dan hilangkan garis miring terakhir.

Kedua URL Neon harus berasal dari branch dan database yang sama. Gunakan URL HTTPS dari dashboard. Paket tidak membutuhkan password Postgres, connection string, atau API key Neon.

## 3. Beri akses kepada PIC

1. PIC bisa pilih **Daftar** di Runtut dan memasukkan email serta password. Jika Neon meminta verifikasi, PIC mengikuti petunjuk dari email. Pengelola juga bisa membuat akun PIC dari dashboard Neon **Auth → Users**.
2. Di Neon **Auth → Users**, cari akun berdasarkan email dan salin **User ID**. Di **Postgres database → Tables → public.runtut_members**, tambah baris dengan `user_id` tersebut. Isi `role` dengan `editor` untuk **Editor** atau `viewer` untuk **Hanya lihat**.
3. PIC masuk dengan email dan password. Jika akun dibuat oleh pengelola atau sebelumnya memakai OTP, PIC bisa memilih **Buat atau lupa password?** untuk mengatur password pertama lewat kode pemulihan email. Untuk mengubah izin, edit kolom `role`. Untuk mencabut akses, hapus baris PIC dari `runtut_members`.

Jika User ID sulit ditemukan di dashboard, cari dari **SQL Editor**. Ganti alamat contoh dengan email PIC.

```sql
select id, email
from neon_auth."user"
where lower(email) = lower('pic@contoh.org');
```

Akun Neon Auth yang belum terdaftar di `runtut_members` tidak bisa membuka data. Semua anggota yang diberi akses dapat membaca satu ruang kerja yang sama. Editor juga dapat mengubah data.

## 4. Uji sebelum memasukkan data kerja

| Akun atau kondisi | Hasil yang diharapkan |
| --- | --- |
| Editor | Bisa membuat target contoh dan melihatnya lagi setelah memuat ulang. |
| Hanya lihat | Bisa membaca target contoh. Perubahan ditolak. |
| Email terverifikasi yang belum diberi peran | Akses ditolak dan data ruang kerja tidak muncul. |
| Peran dihapus saat PIC masih login | Permintaan berikutnya ditolak. |
| Dua Editor membuka revisi yang sama | Simpan pertama berhasil. Simpan kedua ditolak dan Runtut memuat data terbaru. |

Periksa juga dua tabel Runtut pada halaman **Data API**. Row Level Security harus aktif pada keduanya. Uji Netlify, pengiriman email, dan akses database memerlukan proyek Neon yang telah dikonfigurasi.

**Jika kode tidak masuk**, periksa **Auth → Domains**, status Email OTP, dan penyedia email. **Jika ruang kerja belum siap**, periksa kedua URL, jalankan `setup.sql` pada database yang benar, lalu refresh schema cache.

### Email autentikasi bermerek

Template Runtut berbahasa Indonesia tersedia untuk kode verifikasi email, reset password, dan kode masuk jika alur itu digunakan. Login dengan password tetap memakai Neon Auth.

1. Verifikasi domain pengirim di Resend. Pada proyek Netlify, simpan `RUNTUT_AUTH_EMAIL_FROM` sebagai satu alamat dari domain tersebut dan `RESEND_API_KEY` sebagai secret untuk Functions. Gunakan kunci dengan izin pengiriman untuk domain itu.
2. Deploy fungsi `auth-email`. Fungsi ini memakai `NEON_AUTH_URL` dan `NEON_DATA_API_URL` yang sudah dipakai webapp.
3. Di branch Neon Auth yang sesuai, periksa webhook yang sudah terpasang. Untuk konfigurasi tanpa webhook lain, aktifkan event `send.otp` dengan URL HTTPS `/.netlify/functions/auth-email` pada domain deploy tersebut. Neon mengalihkan semua email OTP untuk branch itu ke webhook ini. Jika webhook lain sudah ada, gabungkan pemrosesan event pada webhook yang sedang dipakai sebelum mengubah konfigurasi.
4. Uji pendaftaran dan reset password dengan akun uji di branch yang dikonfigurasi. Gunakan alamat pengirim dari domain yang sudah diverifikasi. Hapus langganan `send.otp` jika perlu mengembalikan pengiriman email OTP bawaan Neon.

Rujukan [Customize emails](https://neon.com/docs/auth/guides/customize-emails) dan [Webhooks](https://neon.com/docs/auth/guides/webhooks).

### Banyak organisasi

1. Pada branch yang sama dengan Auth dan Data API, jalankan `setup.sql` jika ini instalasi baru, lalu jalankan `organizations.sql` sekali melalui SQL Editor. Jalankan `test-organizations.sql` hanya pada database uji yang terisolasi. Untuk instalasi yang berjalan, jangan menjalankan ulang `setup.sql` setelah cutover.
2. Sebagai pemilik database, tetapkan satu identitas Superadmin di `runtut_private.superadmin`. Cari akun di `neon_auth."user"` dengan email dan pastikan emailnya terverifikasi. Simpan ID pengguna, bukan email yang dikirim oleh formulir. Contoh dengan alamat pengganti:

   ```sql
   insert into runtut_private.superadmin (singleton, user_id)
   select true, id::text from neon_auth."user"
   where lower(email) = lower('superadmin@example.com') and "emailVerified" is true;
   ```

3. Refresh schema Data API bila diperlukan. Aktifkan `RUNTUT_ORGANIZATIONS=true` untuk Netlify Functions pada deploy yang ingin menggunakan sistem organisasi. Login Superadmin tanpa kode untuk membuka Konfirmasi Superadmin. Akun lain masuk dengan kode 6 digit setelah email terverifikasi. Anggota baru mendapat peran **Hanya lihat**. PIC yang ditetapkan mendapat **Editor** dan akses ke Konfirmasi Organisasi.
4. Untuk data lama, tentukan workspace tujuan secara eksplisit. Setelah membuat organisasi itu, hentikan sementara penulisan ke workspace lama, salin state ke baris `runtut_org_workspace` milik ID organisasi yang dituju, lalu bandingkan state dan jumlah data sebelum memberi akses. Jangan migrasikan daftar anggota lama ke organisasi lain tanpa penetapan peran. Arsipkan tabel lama dan cabut akses Data API ke `runtut_workspace` dan `runtut_members` sesudah cutover. Penyimpanan state lama dan baru terpisah.
5. Uji dua akun pada dua organisasi berbeda. Verifikasi akses langsung Data API dan jalur normal app. Pastikan Viewer tidak dapat menyimpan, PIC tidak dapat membuka pengaturan organisasi lain, dan Superadmin tanpa organisasi tidak dapat membaca data workspace.
