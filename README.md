# CentSSH 1.0.2 • Private release candidate — Mac ดู MAC-START.md

เปิด release/CentSSH_1.0.2_x64.exe บน Windows x64 ที่มี WebView2 หรือใช้ Setup/MSI อย่างใดอย่างหนึ่ง ไฟล์ทดลองยังไม่ได้ลงนาม

- Settings > Appearance เลือกธีมสว่าง Arctic White, Soft Gray, Porcelain Blue หรือ Warm Ivory รวมถึงธีมมืด 4 แบบและ System
- Terminal > Monitor อ่าน CPU, RAM, ดิสก์ /, เครือข่าย และ uptime บน Linux ทุก 5 วินาทีผ่าน SSH แยกช่อง ต้องมี /proc, awk และ df รอสองรอบสำหรับ CPU และเครือข่าย กด Stop เมื่อเลิกใช้ เพราะเปลี่ยนหน้าแล้วยังอ่านต่อ
- SFTP เลือกไฟล์ Local หรือ Remote แล้วกด Edit เปิดหลายแท็บได้ ใช้ Ctrl+S แล้วยืนยัน รองรับไฟล์ข้อความ UTF-8 ไม่เกิน 2 MiB ควรทดลองกับสำเนาก่อน การแทนที่อาจเปลี่ยน metadata หรือถูกเซิร์ฟเวอร์ปฏิเสธ เมื่อหลุดให้ใช้ Copy text ในแท็บ Offline ก่อนปิด งานค้างอยู่ในหน่วยความจำเท่านั้น
- Standard เก็บ centssh.db ใน app data ของ com.centssh.desktop
- Portable เก็บ Data/centssh.db ข้าง executable (นอก .app บน Mac) ต้องมีสิทธิ์เขียน หากพบฐานข้อมูลนี้จะเลือก Portable ก่อน
- ฐานข้อมูลเก็บ Site, Settings และ fingerprint อย่าใส่รหัสผ่านลงใน Note หรือช่อง Site ใด ๆ
- Quick Connect ใช้ SSH, SFTP หรือทั้งคู่โดยไม่สร้าง Site ไม่อ่านหรือจำรหัสผ่านใน OS และไม่เพิ่มประวัติการเชื่อมต่อหรือการโอน เมื่อไม่เคยบันทึก host key ต้องตรวจ fingerprint ใหม่ทุกครั้ง หากเคยบันทึกแล้วและ key ไม่ตรงจะถูกบล็อก ไฟล์ที่โอนจริงยังอยู่หลังปิด session
- New site ใส่ชื่อ host port username เลือก key path หรือเว้นว่างเพื่อใช้ password กำหนด folder ซ้อนด้วย / แล้ว Save site
- เปิด SSH, SFTP หรือ SSH + SFTP (แยกหน้า เปิด Terminal ก่อน ดูคิวใน Transfers) ตรวจ SHA256 กับผู้ดูแลผ่านช่องทางที่เชื่อถือได้ก่อน Trust ถ้า key เปลี่ยนแอปจะบล็อก
- เลือก Remember เฉพาะเมื่อประสงค์ให้ OS เก็บ password ข้อมูลนี้ไม่ย้ายตาม Data และต้องกด Forget ก่อนลบ Site หากต้องการลบ credential ด้วย
- หน้า SFTP แสดงความคืบหน้าด้านล่างระหว่างโอนเป็นรายไฟล์ กด Pause/Resume หรือ Cancel ได้ที่แถบนี้ โดยรอชุดข้อมูลที่กำลังส่งอยู่ให้จบก่อน ดูประวัติและควบคุมคิวได้ที่ Transfers
- คลิกซ้ำเพื่อยกเลิกการเลือก ดับเบิลคลิกเปิดเฉพาะโฟลเดอร์ ไม่โอนไฟล์ ใช้ Ctrl/Cmd เลือกหลายไฟล์ ลากไปอีกฝั่งหรือกดลูกศร ตรวจปลายทางแล้วกดยืนยันก่อนโอน ต้นฉบับยังอยู่ที่เดิม คิวทำงานทีละรายการต่อ session ใช้ไฟล์ชั่วคราวและตรวจขนาดก่อนเปลี่ยนชื่อ การหลุดกลางทางอาจเหลือ .part เซิร์ฟเวอร์บางรุ่นอาจปฏิเสธการแทนที่ไฟล์ ให้ใช้ชื่อใหม่ ให้ทดสอบกับสำเนาข้อมูลเท่านั้น โฟลเดอร์ปลายทางต้องยังไม่มี
- Export JSON เก็บเฉพาะชื่อ host port username และ folder ไม่เก็บ key path, notes หรือ credential
- รุ่น 0.5.1 ใช้ libssh2 และ OpenSSL ที่คอมไพล์รวมในแอป รองรับ Curve25519 และ Ed25519 หากพบ host key เปลี่ยน ให้หยุดและตรวจสอบกับผู้ดูแลก่อนเสมอ

## Development

Node 24, Rust stable และ Tauri 2 prerequisites ของ OS นั้น ๆ ใช้ MSVC และ Strawberry Perl ใน PATH ก่อน Git Perl บน Windows สำหรับ Build เท่านั้น

```
npm ci --ignore-scripts
npm run tauri -- dev
npm run build
cargo test --release --manifest-path src-tauri/Cargo.toml --features custom-protocol
npm run tauri -- build
```

ชุดทดสอบใช้ mock.cjs บน loopback เท่านั้น ต้องใช้ Node ใน PATH ดูผลและข้อจำกัดใน PROJECT_HANDOFF.md และ ROADMAP.md





## 0.7.6
- คลิกหัว Name, Size, Modified, Mode เพื่อเรียงขึ้น/ลง โฟลเดอร์อยู่ก่อนเสมอ ลากขอบหัวตารางเพื่อปรับความกว้าง แต่ละฝั่งจำการเรียงระหว่างเปิด session
- ลากไฟล์จาก Explorer ลงแผง Remote ได้ ส่วนโฟลเดอร์ใช้แผง Local เลือกไฟล์แล้วกด External เพื่อเปิดสำเนาฝั่ง Local ด้วยโปรแกรมแก้ข้อความของ OS กด Upload saved changes หลังบันทึกหากต้องการส่งกลับ สำเนายังคงอยู่บนเครื่อง
- Delete ลบถาวร เฉพาะไฟล์และโฟลเดอร์ว่าง chmod เปลี่ยนสิทธิ์ฝั่ง Remote ใช้เลขฐานแปด
- คิว Transfers มีประวัติ 100 รายการต่อ Site ใน SQLite รวมชื่อไฟล์ เวลา ทิศทางและผลลัพธ์ Retry ใช้ได้ภายใน session เดิม
- Terminal บน Mac เลือกข้อความแล้วใช้ Cmd+C และใช้ Cmd+V เพื่อวาง กด Ctrl+C เพื่อหยุดคำสั่ง หรือคลิกขวา Copy/Paste, Ctrl + scroll, Fullscreen, ลากแท็บเพื่อจัดลำดับ เปิดหลายแท็บแล้วเลือก Split แสดงทุกแท็บ Terminal
- เมื่อหลุด กด Reconnect เพื่อเชื่อมต่อใหม่ ไม่มีการรันคำสั่งเดิมซ้ำ Connect ms คือเวลาสร้าง TCP ครั้งแรก SFTP ms คือเวลาเรียก realpath เมื่อส่ง keepalive
- หลัง npm run build ทดสอบ UI จำลองบนเครื่องที่มี Edge ด้วย npm ci --prefix tests/ui แล้ว node tests/ui/views70.cjs





## 0.7.6 Windows x64
เลือก Settings > Appearance ได้ 4 ธีมมืด Light และ System ค่า dark เดิมเปลี่ยนเป็น Graphite Dark ไม่มีภาพเครื่องใน inspector เลือกสีทุก Terminal พร้อมกันได้ 6 แบบในแถบ Terminal หรือ Settings > Color scheme แล้ว Save changes ค่าเริ่มต้น Classic CMD ผ่าน TypeScript Vite EXE Setup MSI และ Edge mock IPC รวมตรวจสีข้อความ xterm ไม่ได้ทดสอบกับเซิร์ฟเวอร์ภายนอกหรือ OS อื่น







