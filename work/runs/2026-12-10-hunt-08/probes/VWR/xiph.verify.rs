
#[test]
fn verify_repeated_artist() {
    let mut si = vec![0u8; 34];
    // rate 8000 (20 bits), channels-1=0 (3 bits), bits-1=15 (5 bits), samples 4000 (36 bits)
    let packed: u64 = (8000u64 << 44) | (0u64 << 41) | (15u64 << 36) | 4000u64;
    si[10..18].copy_from_slice(&packed.to_be_bytes());
    let mut vc: Vec<u8> = Vec::new();
    let vendor = b"venx";
    vc.extend((vendor.len() as u32).to_le_bytes());
    vc.extend(vendor);
    let fields: [&[u8]; 3] = [b"ARTIST=Ana", b"ARTIST=Bo", b"GENRE=Rock"];
    vc.extend((fields.len() as u32).to_le_bytes());
    for f in fields {
        vc.extend((f.len() as u32).to_le_bytes());
        vc.extend(f);
    }
    let mut file = b"fLaC".to_vec();
    file.extend([0x00, 0, 0, 34]);
    file.extend(&si);
    file.extend([0x84, 0, (vc.len() >> 8) as u8, vc.len() as u8]);
    file.extend(&vc);
    let len = file.len();
    let mut cur = Cursor::new(file);
    let f = read(&mut cur).unwrap().unwrap();
    println!("VERIFY_TAGS {:?} len {}", tags_of(&f), len);
}
