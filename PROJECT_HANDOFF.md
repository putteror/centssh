# CentSSH — บันทึกส่งต่อ

**สถานะเริ่มต้น** มีภาพออกแบบและแผน ยังไม่มีโค้ด แอปที่รันได้ หรือผลทดสอบ ภาพทั้งหมดเป็น mockup ข้อมูลเซิร์ฟเวอร์เป็นตัวอย่าง ยังไม่ได้ตรวจ toolchain ระยะเวลาที่เคยคุยเป็นเพียงประมาณการ

## เป้าหมาย
Desktop SSH และ SFTP ในโปรแกรมเดียวสำหรับ Windows, Linux และ macOS ใช้โค้ดร่วมกันและสร้างแพ็กเกจแยกตาม OS เริ่มทดลองบน Windows ก่อน แนวทางที่เสนอคือเก็บข้อมูลในเครื่อง ไม่ต้องสมัครบัญชี

## ดีไซน์ที่เจ้าของเลือก
[ภาพหลัก](design/overview.png) มีโลโก้ ไอคอน และ splash screen ชื่อในแอป CentSSH โลโก้ CENTSSH คำอธิบาย SSH & SFTP Client ใช้ข้าวหลามตัดซ้อนสีฟ้าถึงกรมท่าพร้อมเครื่องหมาย >_ สีขาว อิง CentAccess โทน Midnight Blue #08162B น้ำเงิน #0066FF และ Cyan #00D4EF ยังไม่มีไฟล์โลโก้เดี่ยวหรือไอคอนสำหรับติดตั้ง
ใช้แถบไอคอนด้านซ้าย แท็บ Hosts, Terminal, SFTP ด้านบน และสถานะการเชื่อมต่อ แก้จุดคลาดเคลื่อนในภาพ เช่น เมื่อเปิด Settings ให้แสดงเฉพาะ Settings เป็นเมนูที่เลือก
- [SFTP](design/sftp.png) เครื่องผู้ใช้ด้านซ้าย เซิร์ฟเวอร์ด้านขวา แสดง path ขนาด วันแก้ไข และสิทธิ์ไฟล์ พร้อมปุ่มอัปโหลดและดาวน์โหลด
- [ลากหลายไฟล์](design/sftp-drag.png) เน้นปลายทาง แสดงคิวด้านล่าง ความคืบหน้า ความเร็ว เวลาคงเหลือ หยุดชั่วคราว ยกเลิก และประวัติ
- [SSH](design/terminal.png) แท็บแยกตามเครื่อง ค้นหา แบ่งจอ แสดง IP พอร์ต latency และ encoding
- [ตั้งค่า](design/settings.png) General, Appearance, Terminal, SSH, SFTP, Shortcuts ตัวอย่าง JetBrains Mono 14 px ปรับ cursor, scrollback, copy on select พร้อม preview
- design/archive เก็บต้นฉบับ CentAccess ภาพสำรวจ 5 แบบ และแนวคิดเดิม PutterShell ซึ่งเลิกใช้ชื่อนี้แล้ว

## Site Manager
ผู้ใช้ต้องการบันทึก Site เพื่อกลับมาเชื่อมต่อได้ เสนอให้เป็นหน้าแรก มีโฟลเดอร์ซ้อน รายการโปรด ล่าสุด ค้นหาชื่อหรือ IP เพิ่ม แก้ไข ทำสำเนา ลบ และดับเบิลคลิกเปิด
เก็บชื่อ host/IP พอร์ต (เริ่มที่ 22) username วิธีล็อกอิน password หรือ key ตัวอ้างอิง credential หรือ path ของ key โฟลเดอร์เริ่มต้นทั้งสองฝั่ง สี หมายเหตุ และโหมดเริ่มต้น เสนอปุ่ม Connect SSH, Open SFTP และ Open Both โดยโหมดสุดท้ายแสดงไฟล์ด้านบนและ terminal ด้านล่าง ยังไม่มีภาพหน้า Hosts หรือฟอร์มเชื่อมต่อ

## เทคโนโลยีที่เสนอ ยังปรับได้
Tauri 2, React + TypeScript, Rust, xterm.js และ SQLite สำหรับข้อมูลทั่วไป ตรวจความเหมาะสมของ russh หรือ OpenSSH สำหรับ PTY และ SFTP ก่อนเลือก ใช้ credential store ของ OS เช่น Windows Credential Manager, macOS Keychain, Linux Secret Service หากไม่มีให้ถามเมื่อเชื่อมต่อและไม่บันทึก
แยกการเข้าถึงไฟล์และ SSH ไว้ฝั่ง Rust จำกัดสิทธิ์ frontend ตรวจ fingerprint ครั้งแรกและหยุดเมื่อ host key เปลี่ยน หลีกเลี่ยงการบันทึกข้อมูลลับลงประวัติ

## 0.5.0 Windows x64 รุ่นทดลอง 2026-12-27
- ดู README.md สำหรับวิธีใช้และ Build มี EXE, NSIS และ MSI พร้อม SHA256SUMS ใน release/ ยังไม่ลงนาม
- ใช้ Tauri 2, React, TypeScript, SQLite, xterm.js, Rust ssh2/libssh2, keyring และ CSS ตรง Electron ถูกนำออก Node ssh2 ใช้เฉพาะ mock
- ผ่าน npm run build และ cargo test --release --manifest-path src-tauri/Cargo.toml --features custom-protocol บน Windows ทดสอบ SQLite เปิดใหม่, password ผิด/ถูก, fingerprint ใหม่/เดิม/เปลี่ยน, PTY resize/echo ไทย, SFTP list สองฝั่งและโอนกลับ 1 MiB เทียบทุกไบต์ รวมตรวจชื่อไทยและการแจ้งไฟล์ซ้ำ ด้วยเซิร์ฟเวอร์จำลองในเครื่อง
- ทดสอบ UI Windows Portable ด้วยฐานข้อมูลจำลอง dist-qa แยกจาก release ผ่านการทำสำเนา ค้นหา ลบ เปิดใหม่ และตรวจค่าที่บันทึกจาก Settings ใน SQLite เปิดสำเนาที่ SHA256 ตรงกับ release ได้
- ยังไม่ได้ยืนยัน private key/passphrase, credential store, การเชื่อมต่อผ่าน GUI ครบวงจรกับเครื่องจริง, หลายแท็บ, split, โฟลเดอร์, pause/cancel, เน็ตหลุด, ไฟล์ใหญ่, import/export และติดตั้ง/ถอน ยังไม่มี macOS/Linux artifacts หรือผล CI มี workflow รอ runner เครื่องนี้ไม่มี Git remote
- ยังขาด Settings ครบทุกหมวด, latency, retry, history ถาวร, เปลี่ยนชื่อ/ลบไฟล์ และการเขียนไฟล์ชั่วคราวก่อนแทนที่ การยกเลิกหรือขาดการเชื่อมต่ออาจทิ้งไฟล์ไม่ครบ ใช้ข้อมูลทดสอบเท่านั้น

## 0.5.1 Windows x64
- UI Hosts ตาม design/hosts-dark-1200.png และ hosts-light-1200.png พร้อม Sidebar ย่อได้, Dark / Light / System, Ctrl+K, รายละเอียดและกิจกรรมล่าสุด, Transfers แยกหน้า
- Windows เปลี่ยนจาก WinCNG เป็น libssh2 + vendored OpenSSL ใช้ Strawberry Perl ตอน Build เพิ่ม KEX และข้อความวินิจฉัยก่อน auth คงการบล็อก fingerprint ที่เปลี่ยน
- ผ่าน TypeScript/Vite และ cargo test --release --features custom-protocol สามชุด loopback บังคับ Curve25519 กับ Ed25519, ECDH P-256 กับ RSA, DH group14 SHA256 กับ RSA รวม PTY รหัสผิด fingerprint เปลี่ยนและ SFTP 1 MiB
- Build EXE, NSIS, MSI ผ่าน เปิด EXE ชุดเดียวกับ release ผ่าน ทดสอบฐานข้อมูลจำลองเดิม Dark สลับ Light ย่อ Sidebar แล้วเปิดใหม่ยังจำค่าได้ ตรวจ dumpbin ไม่พบ dependency DLL ของ OpenSSL หรือ libssh2
- ยังไม่ได้ทดสอบปลายทางที่พบ Session(-5), macOS/Linux, System theme ตาม OS, ติดตั้ง/ถอน, private key และ credential store ข้อจำกัดการเขียนทับเดิมยังอยู่

## 0.5.2 Windows x64
- แทนหน้า Both เดิมด้วย Terminal, SFTP, Transfers แยกเต็มพื้นที่ SSH + SFTP เปิด Terminal ก่อน สลับผ่าน Sidebar หรือปุ่มบนแถบ session ใช้ค่า Both เดิมในฐานข้อมูล
- ผ่าน TypeScript, Vite, cargo test release loopback และทดสอบหน้าเว็บใน Edge headless จำลอง IPC 1200x780 สลับ 5 ครั้ง เห็นทีละหน้า สูง 619 px เรียก probe/auth ครั้งเดียว ยังไม่ได้ทดสอบ GUI กับเซิร์ฟเวอร์จริงหรือ OS อื่น

## v0.7.0 Windows x64 Beta
- Build แยก release/CentSSH_0.7.0_x64.exe พร้อม setup และ MSI ไม่ทับ EXE เก่า ดูวิธีใช้และข้อจำกัดใน README.md
- เพิ่ม Diagnostics, Retry/Edit, Reconnect ด้วยปุ่ม, Keepalive, เวลาเชื่อมต่อ, แท็บและ split สองทิศทาง, เตือน paste, Fullscreen, เครื่องมือ SFTP และคิวพร้อมประวัติ โอนไฟล์ผ่านไฟล์ชั่วคราว
- TypeScript/Vite ผ่าน cargo test release ผ่าน 3 วิธี KEX บน SSH จำลอง รวมยกเลิก download ทับไฟล์เดิมแล้วตรวจข้อมูล โอนใหม่สำเร็จ ยกเลิก upload จาก chunk และตรวจไฟล์เดิมด้วย mock
- Edge headless IPC จำลองผ่านแยกหน้า เรียงชื่อ ขนาด วันที่ Mode แยกฝั่ง refresh ปรับขนาดคอลัมน์ drop ไฟล์จำลอง เปิดแท็บซ้ำ split แนวตั้งและ auth error
- ยังไม่ได้ทดสอบกับ server ภายนอก, Explorer และ editor จริง, การหลุดระหว่างโอนบน network จริง, การรักษา metadata หลังแทนที่, clipboard, installer และ OS อื่น ไฟล์ไม่ลงนาม ยังไม่ควรใช้เขียนทับข้อมูลสำคัญโดยไม่มีสำเนา

## 0.7.1 Windows x64
แก้สีพื้นเซลล์บังแถวที่เลือก เพิ่ม ✓ ชื่อ จำนวน และปุ่มล้างการเลือกต่อฝั่ง Build EXE NSIS MSI ผ่าน Edge headless จำลอง IPC ผ่านทั้งสองธีมสองฝั่งทั้งเลือกเดี่ยวและหลายไฟล์ ยังไม่ได้ทดสอบกับเซิร์ฟเวอร์ภายนอก

## 0.7.2 Windows x64
ปรับ Light Mode อิง CentAccess คง Dark Mode และสีใน Terminal ดูภาพจำลอง design/light-hosts.png และ light-sftp.png ผ่าน TypeScript Vite EXE NSIS MSI และ Edge headless ใช้ IPC จำลอง ตรวจ Hosts 1200x780 และ 850x590, SFTP สองธีม เลือกและเรียงไฟล์ แท็บและ Dialog ยังไม่ได้ทดสอบติดตั้งหรือเครื่องจริงภายนอก

## 0.7.3 Windows x64
Quick Connect ชั่วคราว ไม่เก็บ site, credential, history หรือ fingerprint ใหม่ ตรวจ known host เดิม ผ่าน TypeScript/Vite, Edge mock IPC เปิด Both และปิดไม่บันทึก, Rust loopback SSH ไม่เก็บ key ใหม่และบล็อก key เปลี่ยน EXE Setup MSI ผ่าน ยังไม่ทดสอบเซิร์ฟเวอร์จริงหรือ OS อื่น

## 0.7.4 Windows x64
ลดแสงสีฟ้ามุมซ้าย Light ปรับ Dark Midnight Blue และใช้โครงหน้าเดียวกัน ภาพ mock UI ใน design/light74.png และ dark74.png ผ่าน TypeScript Vite EXE Setup MSI และ Edge headless IPC จำลองสองธีมที่ 850x590 และ 1200x780 ไม่ได้ทดสอบติดตั้งหรือเชื่อมต่อภายนอก

## 0.7.5 Windows x64
เลือก Settings > Appearance ได้ 4 ธีมมืด Light และ System ค่า dark เดิมเปลี่ยนเป็น Graphite Dark ไม่มีภาพเครื่องใน inspector เลือกสีทุก Terminal พร้อมกันได้ 6 แบบในแถบ Terminal หรือ Settings > Color scheme แล้ว Save changes ค่าเริ่มต้น Classic CMD ผ่าน TypeScript Vite EXE Setup MSI และ Edge mock IPC รวมตรวจสีข้อความ xterm ไม่ได้ทดสอบกับเซิร์ฟเวอร์ภายนอกหรือ OS อื่น

## 0.7.6 Windows x64
แก้ xterm วัดพื้นที่ด้านในและ Preview ยุบ ผ่าน TypeScript Vite EXE Setup MSI และ Edge จำลอง IPC ตรวจขอบ Terminal ที่ 1188x780, 850x590, 1200x780 และ split แนวตั้ง Preview ที่ 850x590 ยังไม่ได้ตรวจ DPI อื่นหรือเซิร์ฟเวอร์ภายนอก design/light-options.png เป็นภาพเทียบ 4 ธีม ยังไม่ได้เพิ่มในแอป

## 0.8.1 Windows x64
เพิ่ม Light 4 แบบ, Terminal Monitor สำหรับ Linux ทุก 5 วินาทีเมื่อเปิด และ Editor หลายแท็บ Local/Remote UTF-8 สูงสุด 2 MiB ตรวจเนื้อหาก่อนแทนที่ ผ่าน TypeScript/Vite, Rust release loopback (SSH/SFTP จำลอง อ่านค่า Monitor บันทึกภาษาไทยและตรวจ conflict), Edge mock IPC (ธีม Monitor Editor), Tauri EXE Setup MSI พร้อม SHA256SUMS ใน release ยังไม่ได้ทดลองติดตั้ง ทดสอบเครื่องภายนอก macOS หรือ Linux ให้ตรวจการแทนที่ไฟล์บน OpenSSH ด้วยสำเนาก่อน เซิร์ฟเวอร์อาจไม่อนุญาตให้ rename ทับ และงานที่ยังไม่บันทึกอาจหายเมื่อหลุด

## 0.8.2 Windows x64
SFTP ทั้งสองฝั่ง คลิกซ้ำยกเลิกเฉพาะรายการนั้น ดับเบิลคลิกเปิดเฉพาะโฟลเดอร์ ไม่โอนไฟล์ ผ่าน Edge mock IPC ตรวจคำสั่ง copy/list การเลือกหลายรายการ และลากวาง ผ่าน TypeScript/Vite และ Tauri EXE Setup MSI ยังไม่ได้ทดสอบเซิร์ฟเวอร์จริง ติดตั้งหรือ OS อื่น

## 0.8.3 Windows x64
เพิ่ม progress ใน SFTP ตามไบต์ของไฟล์ที่กำลังโอน แสดงคิว อัตราและเวลาประมาณ ผ่าน Edge mock IPC ลากไฟล์ 1 MiB ตรวจ 50% และปิดแถบเมื่อเสร็จ ผ่าน TypeScript/Vite และ Tauri EXE Setup MSI ยังไม่ได้ทดสอบไฟล์ใหญ่บนเซิร์ฟเวอร์จริง การติดตั้งหรือ OS อื่น

## 0.8.4 Windows x64
เพิ่ม Pause/Resume และ Cancel ในแถบ SFTP ใช้ชุดควบคุมเดียวกับ Transfers ผ่าน Edge mock IPC หยุดและโอนต่อจนจบ ยกเลิกกลางอัปโหลดก่อนส่งชุดถัดไป ผ่าน TypeScript/Vite และ Tauri EXE Setup MSI ยังไม่ได้ตรวจการลบไฟล์ชั่วคราวบนเซิร์ฟเวอร์จริง การติดตั้งหรือ OS อื่น

## 0.8.5 Windows x64
ยืนยันก่อนเข้าคิวโอนทั้งสองทิศทาง แสดงต้นทาง ปลายทาง จำนวนและชื่อสูงสุด 5 รายการ ถามเขียนทับแยก ผ่าน Edge mock IPC กดยกเลิกทั้งลากและลูกศร ไม่มีคำสั่ง copy และยังเลือกไฟล์ไว้ รวมทั้งทดสอบยืนยันลากไฟล์ภายนอก ผ่าน TypeScript/Vite และ Tauri EXE Setup MSI ยังไม่ได้ทดสอบบนเซิร์ฟเวอร์จริง การติดตั้งหรือ OS อื่น

## 1.0.0 Private release candidate
Windows x64 EXE NSIS MSI และ Mac-Build ZIP แบบซอร์สพร้อม Build-Mac.command ใน release ตรวจ ZIP CRC และ Bash syntax พร้อม SHA256SUMS และรายการ dependency Windows/npm แล้ว ยังไม่เผยแพร่
ผ่าน npm audit, TypeScript/Vite, Edge mock UI (เตือนปิด session และเก็บแท็บ Offline), Rust release loopback SHA-256 ไปกลับ 1/5/10 GiB ผลใน test100.log และทดสอบเพิ่มเติม PEM สองแบบ SSH สอง session ตัดเซิร์ฟเวอร์ระหว่างดาวน์โหลดและกรอง export ใน release1test.log รันแยกชุดใหญ่
ยังไม่ทดสอบ native close, ติดตั้ง/ถอน, Mac/Linux, โฮสต์ภายนอก, 8–24h soak หรือ Rust advisory audit ไม่ได้ลงนามสาธารณะหรือ notarize ไม่มี remote GitHub สำหรับรัน CI ไม่ได้ทำ auto-update รอช่องทางเผยแพร่ที่ยืนยันแล้ว

## 1.0.1 macOS Terminal
รับ Command+C/V ที่ Terminal และ native copy/paste โดยตรง คง Ctrl+C และถามก่อนวางหลายบรรทัด ผ่าน npm run build และ Edge จำลอง Meta+C/V กับ clipboard ตรวจวางครั้งเดียว ยกเลิกข้อความหลายบรรทัด และ Ctrl+C ยังไม่ได้ทดสอบ WKWebView หรือ clipboard จริงบน Mac

## 1.0.2 Terminal paste
แบ่ง write ไม่เกิน 2048 UTF-16 code units ไม่แยก surrogate pair รักษาลำดับการวาง รอ xterm ประมวลผลก่อนอ่านต่อ refresh เมื่อวางและกลับมาโฟกัส ให้ Terminal รับ Ctrl+K ผ่าน TypeScript/Vite และ Edge จำลอง alternate screen, bracketed paste 4000 บรรทัดไทยกับ emoji, redraw และออกจากหน้าจอ GNU nano 7.2 ใน PTY Windows ทดสอบแยก วางหลายบรรทัดและบันทึกได้ ไม่พบจอดำ ยังไม่ได้ยืนยันบน Mac หรือ SSH จริง

## 1.0.3 macOS Terminal clipboard
ใช้ pbcopy/pbpaste ผ่าน pipe เฉพาะ session ที่เปิด Terminal จำกัดข้อความ 8 MiB, Option+ลากเลือกขณะโปรแกรมจับเมาส์, เมนูคลิกขวาและ Command+C/V ตรวจ focus ก่อนวาง ผ่าน TypeScript/Vite, Edge ปกติและ MOCK_MAC=1 จำลอง IPC, Rust release 3 tests ผ่าน ไม่ได้รัน bulk ซ้ำ ยังไม่ได้ทดสอบ clipboard, WKWebView และ nano บน Mac จริง
