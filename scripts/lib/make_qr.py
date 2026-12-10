#!/usr/bin/env python3
"""배포 URL → QR PNG. 사용: python3 scripts/lib/make_qr.py <url> <out.png>"""
import sys

import qrcode

url, out = sys.argv[1], sys.argv[2]
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=16, border=2)
qr.add_data(url)
qr.make(fit=True)
qr.make_image(fill_color="#16181D", back_color="white").save(out)
print(f"{out}: {url}")
