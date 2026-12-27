# CentSSH 1.0.3 สำหรับทดลองบน Mac

1. แตก ZIP ไปยังโฟลเดอร์ที่เขียนได้ ต้องมีอินเทอร์เน็ตสำหรับดาวน์โหลด dependencies, Node.js 24 พร้อม npm, Rust stable ผ่าน rustup และ Xcode Command Line Tools
2. เปิด Terminal ที่โฟลเดอร์ซึ่งมีไฟล์ Build-Mac.command แล้วพิมพ์ `bash Build-Mac.command` หรือดับเบิลคลิกสคริปต์ หากขาดเครื่องมือให้ติดตั้งตามข้อความแล้วเปิดใหม่
3. สคริปต์จะสร้างและทดสอบบนเครื่องนี้ตามสถาปัตยกรรมของ Terminal ใช้ Terminal แบบ native บน Apple Silicon หรือ Intel รอจน DMG เปิดขึ้น ลาก CentSSH ลง Applications แล้วเปิดจาก Applications
4. เลือก Standard ข้อมูลอยู่ที่ ~/Library/Application Support/com.centssh.desktop/centssh.db เลือก Quick Connect เพื่อทดลองโดยไม่บันทึกไซต์ ตรวจ fingerprint กับผู้ดูแลก่อนยืนยันทุกครั้งที่มีคำถาม
5. ใช้ไฟล์สำเนาทดลองส่งไปกลับ ตรวจ Pause, Resume และ Cancel ทดสอบ Cmd+S กับไฟล์ UTF-8 และเปิดแอปใหม่เพื่อตรวจการบันทึกค่า

สคริปต์สร้าง DMG และ SHA256SUMS.txt ใน CentSSH-Mac.* ใช้ลายเซ็นเฉพาะเครื่องสำหรับการทดลองโดยค่าเริ่มต้น ยังไม่ผ่าน Apple notarization ไม่ต้องปิด Gatekeeper หากพบข้อผิดพลาดให้เก็บข้อความจาก Terminal โดยตัดชื่อเครื่องและข้อมูลส่วนตัวออก

ถ้าใช้ GitHub Actions ให้ใช้ workflow CentSSH บน macOS แล้วดาวน์โหลด artifact ที่ตรงกับ CPU โดยผู้ดูแลโครงการ ยังไม่ได้อัปโหลดโค้ดหรือเผยแพร่ไฟล์
ใน Terminal เลือกข้อความแล้วกด ⌘C และวางด้วย ⌘V หรือคลิกขวา หาก nano หรือ vim จับเมาส์ ให้กด Option ค้างแล้วลากเพื่อเลือก ลองวางภาษาไทยหลายบรรทัดในไฟล์ทดสอบและตรวจว่าเนื้อหาไม่ซ้ำ
