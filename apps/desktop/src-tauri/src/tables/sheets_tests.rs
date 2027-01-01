use super::*;
use std::path::Path;

fn demo(name: &str) -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../fixtures/demo/sheets")
        .join(name)
}

fn sheet<'a>(b: &'a Book, name: &str) -> &'a SheetPart {
    b.summary.sheets.iter().find(|s| s.name == name).unwrap()
}

fn cell(b: &Book, sheet: &str, r: u32, c: u32) -> Option<Cell> {
    let at = b
        .summary
        .sheets
        .iter()
        .position(|s| s.name == sheet)
        .unwrap();
    let page = b.rows(at, r, 1, &Limits::DEFAULT).unwrap();
    page.cells
        .into_iter()
        .find(|(_, col, _)| *col == c)
        .map(|(_, _, cell)| cell)
}

#[test]
fn an_xlsx_reads_its_saved_values_formulas_formats_merges_and_hidden_sheets() {
    let before = std::fs::read(demo("tide-log-2026.xlsx")).unwrap();
    let b = open(&demo("tide-log-2026.xlsx"), &Limits::DEFAULT)
        .unwrap()
        .unwrap();
    assert_eq!(b.summary.format, "xlsx");
    let names: Vec<(&str, &str)> = b
        .summary
        .sheets
        .iter()
        .map(|s| (s.name.as_str(), s.state.as_str()))
        .collect();
    assert_eq!(
        names,
        [
            ("Summary", "visible"),
            ("Readings", "visible"),
            ("Stations", "visible"),
            ("Lookup", "hidden"),
            ("_calc", "very")
        ]
    );
    let summary = sheet(&b, "Summary");
    assert_eq!(
        (summary.rows, summary.cols, summary.formulas, summary.merged),
        (17, 7, 37, 3)
    );
    assert_eq!(sheet(&b, "Readings").rows, 2_601);
    assert_eq!(sheet(&b, "Lookup").rows, 4);

    // F5: a percentage worked out by the app that saved it.
    let f5 = cell(&b, "Summary", 4, 5).unwrap();
    let Some(Value::Real { v: Some(v), .. }) = f5.v else {
        panic!("{f5:?}")
    };
    assert!((v - 0.034_562_211_981_566_82).abs() < 1e-12);
    assert_eq!(b.summary.formats[f5.x.unwrap() as usize], "0.0%");
    assert!(f5.f.as_deref().unwrap().starts_with("COUNTIFS("));
    // G5 is an error as saved; B12 a formula never worked out.
    assert_eq!(
        cell(&b, "Summary", 4, 6).unwrap().v,
        Some(Value::Err {
            v: "#DIV/0!".into()
        })
    );
    let b12 = cell(&b, "Summary", 11, 1).unwrap();
    assert_eq!(
        (b12.v, b12.f.as_deref()),
        (Some(Value::None), Some("B11*2"))
    );
    let page = b.rows(1, 0, 5_000, &Limits::DEFAULT).unwrap();
    assert_eq!(page.to, 2_000, "a page is at most 2,000 rows");
    assert!(page.cells.iter().all(|(r, _, _)| *r < 2_000));
    assert!(b.summary.parts.is_some_and(|n| n > 5));
    assert!(!b.summary.macros && b.summary.links.is_empty());
    assert_eq!(std::fs::read(demo("tide-log-2026.xlsx")).unwrap(), before);
}

#[test]
fn an_ods_reads_the_same_page_with_merges_from_its_spans() {
    let b = open(&demo("tide-log-2026.ods"), &Limits::DEFAULT)
        .unwrap()
        .unwrap();
    assert_eq!(b.summary.format, "ods");
    assert!(
        b.summary.sheets.iter().any(|s| s.state == "hidden"),
        "{:?}",
        b.summary.sheets
    );
    let first = &b.summary.sheets[0];
    assert!(first.merged >= 1, "{first:?}");
    assert!(first.formulas >= 1, "{first:?}");
    let page = b.rows(0, 0, 2_000, &Limits::DEFAULT).unwrap();
    assert!(
        page.merges
            .iter()
            .any(|m| m[0] == 0 && m[1] == 0 && m[3] > 0),
        "{:?}",
        page.merges
    );
}

#[test]
fn an_xls_reads_its_biff_cells_and_its_compound_directory() {
    let b = open(&demo("harbour-dues-1999.xls"), &Limits::DEFAULT)
        .unwrap()
        .unwrap();
    assert_eq!(b.summary.format, "xls");
    let names: Vec<(&str, &str)> = b
        .summary
        .sheets
        .iter()
        .map(|s| (s.name.as_str(), s.state.as_str()))
        .collect();
    assert_eq!(names, [("Dues", "visible"), ("Notes", "hidden")]);
    let compound = b.summary.compound.as_ref().unwrap();
    assert_eq!(compound.sector, 512);
    assert!(
        compound.streams.iter().any(|(n, _)| n == "Workbook"),
        "{:?}",
        compound.streams
    );
    let d12 = cell(&b, "Dues", 11, 3).unwrap();
    let Some(Value::Real { v: Some(v), .. }) = d12.v else {
        panic!("{d12:?}")
    };
    assert!((v - 797.3).abs() < 1e-9);
    assert_eq!(d12.f.as_deref(), Some("SUM(D4:D11)"));
    assert_eq!(sheet(&b, "Dues").merged, 1);
}

#[test]
fn a_workbook_stops_at_its_cell_cap_and_says_where() {
    let limits = Limits {
        cells: 100,
        ..Limits::DEFAULT
    };
    let b = open(&demo("tide-log-2026.xlsx"), &limits).unwrap().unwrap();
    let cut: Vec<_> = b
        .summary
        .sheets
        .iter()
        .filter_map(|s| s.cut.as_deref())
        .collect();
    assert!(!cut.is_empty());
    assert!(b.summary.sheets.iter().map(|s| s.cells).sum::<u32>() <= 100);
}

#[test]
fn bytes_that_are_not_a_workbook_are_none() {
    let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/demo/data/vault.db");
    assert!(open(&p, &Limits::DEFAULT).unwrap().is_none());
}

/// A zip of `parts`, by name, stored.
fn zip_of(parts: &[(&str, &str)]) -> Vec<u8> {
    use std::io::Write;
    let mut out = std::io::Cursor::new(Vec::new());
    let mut z = zip::ZipWriter::new(&mut out);
    let opts =
        zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
    for (name, text) in parts {
        z.start_file(*name, opts).unwrap();
        z.write_all(text.as_bytes()).unwrap();
    }
    z.finish().unwrap();
    out.into_inner()
}

/// An ods holding `content` as its content.xml, stored.
fn ods_with(content: &str) -> Vec<u8> {
    zip_of(&[
        ("mimetype", "application/vnd.oasis.opendocument.spreadsheet"),
        (
            "META-INF/manifest.xml",
            r#"<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>"#,
        ),
        ("content.xml", content),
    ])
}

fn ods_doc(rows: &str) -> String {
    format!(
        r#"<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet><table:table table:name="S">{rows}</table:table></office:spreadsheet></office:body></office:document-content>"#
    )
}

#[test]
fn an_ods_that_repeats_into_millions_of_cells_is_refused_before_it_is_expanded() {
    let doc = ods_doc(
        r#"<table:table-row table:number-rows-repeated="6000"><table:table-cell office:value-type="float" office:value="1" table:number-columns-repeated="16000"/></table:table-row>"#,
    );
    let dir = std::env::temp_dir().join(format!("marxy-ods-bomb-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("bomb.ods");
    std::fs::write(&path, ods_with(&doc)).unwrap();
    let t = std::time::Instant::now();
    let r = open(&path, &Limits::DEFAULT);
    assert!(matches!(r, Err(Fault::Refused(_))));
    assert!(t.elapsed().as_secs() < 2);
}

#[test]
fn an_ods_with_repeated_text_is_counted_by_its_bytes() {
    let text = "a".repeat(10_000);
    let doc = ods_doc(&format!(
        r#"<table:table-row><table:table-cell office:value-type="string" table:number-columns-repeated="90"><text:p>{text}</text:p></table:table-cell></table:table-row>"#
    ));
    let limits = Limits {
        workbook: 100_000,
        ..Limits::DEFAULT
    };
    assert!(ods_extent(doc.as_bytes(), &limits).is_err());
    assert!(ods_extent(doc.as_bytes(), &Limits::DEFAULT).is_ok());
}

#[test]
fn a_small_ods_passes_the_extent_check() {
    let doc = ods_doc(
        r#"<table:table-row table:number-rows-repeated="3"><table:table-cell office:value-type="float" office:value="1" table:number-columns-repeated="4"/></table:table-row>"#,
    );
    assert!(ods_extent(doc.as_bytes(), &Limits::DEFAULT).is_ok());
}

/// Each cell of a one-column book: its value as JSON, and its format's code.
fn column(name: &str, bytes: &[u8]) -> Vec<(serde_json::Value, Option<String>)> {
    let b = open_from(Source::Bytes { name, bytes }, &Limits::DEFAULT)
        .unwrap()
        .unwrap();
    let page = b.rows(0, 0, 100, &Limits::DEFAULT).unwrap();
    page.cells
        .into_iter()
        .map(|(_, _, c)| {
            let code = c.x.map(|x| b.summary.formats[x as usize].clone());
            (serde_json::to_value(c.v).unwrap(), code)
        })
        .collect()
}

/// An xlsx of one sheet: a cell style per code of `codes` from 1 (0 is General), and `rows`, a cell each, as the
/// attributes and the inside of its `c`. `SHARED` is its one shared string.
fn xlsx_with(codes: &[&str], rows: &[(&str, &str)]) -> Vec<u8> {
    const MAIN: &str = r#"xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main""#;
    let escape = |s: &str| s.replace('&', "&amp;").replace('"', "&quot;");
    let formats: String = codes
        .iter()
        .enumerate()
        .map(|(i, c)| {
            format!(
                r#"<numFmt numFmtId="{}" formatCode="{}"/>"#,
                164 + i,
                escape(c)
            )
        })
        .collect();
    let styles: String = (0..codes.len())
        .map(|i| format!(r#"<xf numFmtId="{}" applyNumberFormat="1"/>"#, 164 + i))
        .collect();
    let cells: String = rows
        .iter()
        .enumerate()
        .map(|(i, (attrs, inside))| {
            let r = i + 1;
            format!(r#"<row r="{r}"><c r="A{r}" {attrs}>{inside}</c></row>"#)
        })
        .collect();
    zip_of(&[
        (
            "[Content_Types].xml",
            r#"<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>"#,
        ),
        (
            "_rels/.rels",
            r#"<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#,
        ),
        (
            "xl/workbook.xml",
            &format!(
                r#"<?xml version="1.0"?><workbook {MAIN} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>"#
            ),
        ),
        (
            "xl/_rels/workbook.xml.rels",
            r#"<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>"#,
        ),
        (
            "xl/sharedStrings.xml",
            &format!(r#"<?xml version="1.0"?><sst {MAIN}><si><t>abc</t></si></sst>"#),
        ),
        (
            "xl/styles.xml",
            &format!(
                r#"<?xml version="1.0"?><styleSheet {MAIN}><numFmts>{formats}</numFmts><cellXfs><xf numFmtId="0"/>{styles}</cellXfs></styleSheet>"#
            ),
        ),
        (
            "xl/worksheets/sheet1.xml",
            &format!(
                r#"<?xml version="1.0"?><worksheet {MAIN}><sheetData>{cells}</sheetData></worksheet>"#
            ),
        ),
    ])
}

#[test]
fn an_xlsx_text_cell_names_its_format_when_the_format_says_something_of_text() {
    let bytes = xlsx_with(
        &["0;0;0;\"id: \"@", ";;;", "0.00", "@"],
        &[
            (r#"s="1" t="s""#, "<v>0</v>"),
            (r#"s="1" t="inlineStr""#, "<is><t>in line</t></is>"),
            (r#"s="1" t="str""#, r#"<f>"a"&amp;"b"</f><v>ab</v>"#),
            (r#"s="2" t="s""#, "<v>0</v>"),
            (r#"s="3" t="s""#, "<v>0</v>"),
            (r#"s="4" t="s""#, "<v>0</v>"),
            (r#"t="s""#, "<v>0</v>"),
            (r#"s="1""#, "<v>7</v>"),
        ],
    );
    let text = |v: &str| serde_json::json!({ "k": "text", "v": v });
    let id = Some("0;0;0;\"id: \"@".to_string());
    assert_eq!(
        column("t.xlsx", &bytes),
        [
            (text("abc"), id.clone()),
            (text("in line"), id.clone()),
            (text("ab"), id.clone()),
            (text("abc"), Some(";;;".into())),
            // A format with nothing to say of text, the Text format, and General: the text as it is.
            (text("abc"), None),
            (text("abc"), None),
            (text("abc"), None),
            (serde_json::json!({ "k": "real", "v": 7.0 }), id),
        ]
    );
}

#[test]
fn an_xlsx_date_keeps_the_serial_and_the_day_excel_counts() {
    let bytes = xlsx_with(
        &["h:mm:ss", "[h]:mm"],
        &[
            (r#"s="1""#, "<v>60.99999999</v>"),
            (r#"s="1""#, "<v>59</v>"),
            (r#"s="2""#, "<v>1</v>"),
            (r#"s="1""#, "<v>61</v>"),
        ],
    );
    let date = |v: f64, iso: &str| serde_json::json!({ "k": "date", "v": v, "iso": iso });
    let got: Vec<_> = column("t.xlsx", &bytes)
        .into_iter()
        .map(|(v, _)| v)
        .collect();
    // What the page tells the date system from: one day apart from the calendar's count before March 1900, none after.
    assert_eq!(
        got,
        [
            date(60.99999999, "1900-02-29T23:59:59"),
            date(59.0, "1900-02-28T00:00:00"),
            date(1.0, "1900-01-01T00:00:00"),
            date(61.0, "1900-03-01T00:00:00"),
        ]
    );
}

#[test]
fn an_ods_text_style_is_its_formats_text_section() {
    let number = |name: &str, inside: &str| {
        format!(r#"<number:number-style style:name="{name}">{inside}</number:number-style>"#)
    };
    let digits = r#"<number:number number:decimal-places="0" number:min-integer-digits="1"/>"#;
    let maps = |p: &str| {
        format!(
            r#"<style:map style:condition="value()&gt;0" style:apply-style-name="{p}P0"/><style:map style:condition="value()&lt;0" style:apply-style-name="{p}P1"/><style:map style:condition="value()=0" style:apply-style-name="{p}P2"/>"#
        )
    };
    let styles = [
        number("N1P0", digits),
        number("N1P1", &format!("<number:text>-</number:text>{digits}")),
        number("N1P2", "<number:text>none</number:text>"),
        format!(
            r#"<number:text-style style:name="N1"><number:text>id: </number:text><number:text-content/>{}</number:text-style>"#,
            maps("N1")
        ),
        number("N2P0", ""),
        number("N2P1", ""),
        number("N2P2", ""),
        format!(
            r#"<number:text-style style:name="N2">{}</number:text-style>"#,
            maps("N2")
        ),
        r#"<number:text-style style:name="N3"><number:text-content/></number:text-style>"#.into(),
        number("N4", digits),
    ]
    .concat();
    let cells: String = (1..=4)
        .map(|i| format!(r#"<style:style style:name="ce{i}" style:family="table-cell" style:data-style-name="N{i}"/>"#))
        .collect();
    let row = |style: &str| {
        format!(
            r#"<table:table-row><table:table-cell table:style-name="{style}" office:value-type="string"><text:p>abc</text:p></table:table-cell></table:table-row>"#
        )
    };
    let rows = ["ce1", "ce2", "ce3", "ce4"].map(row).concat();
    let doc = ods_doc(&format!(
        r#"{rows}<table:table-row><table:table-cell table:style-name="ce1" office:value-type="float" office:value="7"/></table:table-row>"#
    ))
    .replace(
        "<office:body>",
        &format!(r#"<office:automatic-styles xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0">{styles}{cells}</office:automatic-styles><office:body>"#),
    );
    let id = Some("0;\"-\"0;\"none\";\"id: \"@".to_string());
    let codes: Vec<_> = column("t.ods", &ods_with(&doc))
        .into_iter()
        .map(|(_, code)| code)
        .collect();
    assert_eq!(codes, [id.clone(), Some(";;;".into()), None, None, id]);
}
