"""Turns uploaded files into labelled text, and text into overlapping chunks."""
import re
import xml.etree.ElementTree as ET
import zipfile
from io import BytesIO
from typing import NamedTuple

from pypdf import PdfReader
from pypdf.errors import PyPdfError

MAX_FILE_BYTES = 15 * 1024 * 1024
MAX_UNZIPPED_BYTES = 100 * 1024 * 1024
MAX_WORDS = 200_000

CHUNK_WORDS = 350
OVERLAP_WORDS = 60

WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
DRAWING = "{http://schemas.openxmlformats.org/drawingml/2006/main}"


class UnreadableFile(Exception):
    """The message is shown to the person who uploaded the file."""


class TextChunk(NamedTuple):
    label: str
    text: str


def extract(content: bytes, filename: str) -> list[list[str]]:
    """Return [label, text] for every page, slide or document that has text."""
    readers = {"pdf": _read_pdf, "docx": _read_docx, "pptx": _read_pptx}
    extension = filename.lower().rpartition(".")[2]
    if extension not in readers:
        raise UnreadableFile("Only PDF, DOCX and PPTX files are supported.")
    if len(content) > MAX_FILE_BYTES:
        raise UnreadableFile("The file is larger than 15 MB.")

    try:
        sections = readers[extension](content)
    except (PyPdfError, zipfile.BadZipFile, ET.ParseError, KeyError, ValueError) as error:
        raise UnreadableFile("The file is damaged or password protected.") from error

    # PostgreSQL text cannot hold the null characters some PDFs contain.
    cleaned = [[label, " ".join(text.replace("\x00", "").split())] for label, text in sections]
    cleaned = [section for section in cleaned if section[1]]
    if not cleaned:
        raise UnreadableFile("No text found. Scanned pages need text recognition (OCR) first.")
    if sum(len(text.split()) for _, text in cleaned) > MAX_WORDS:
        raise UnreadableFile(f"The file has more than {MAX_WORDS:,} words. Split it into parts.")
    return cleaned


def chunk(sections: list[list[str]]) -> list[TextChunk]:
    """Split text into chunks of CHUNK_WORDS that share OVERLAP_WORDS with the one before."""
    words = [(word, label) for label, text in sections for word in text.split()]
    chunks = []
    for start in range(0, len(words), CHUNK_WORDS - OVERLAP_WORDS):
        part = words[start : start + CHUNK_WORDS]
        chunks.append(TextChunk(_span(part[0][1], part[-1][1]), " ".join(word for word, _ in part)))
        if start + CHUNK_WORDS >= len(words):
            break
    return chunks


def _span(first: str, last: str) -> str:
    """("page 2", "page 3") becomes "pages 2-3"."""
    if first == last:
        return first
    kind, _, number = first.partition(" ")
    return f"{kind}s {number}-{last.rpartition(' ')[2]}"


def _read_pdf(content: bytes) -> list[tuple[str, str]]:
    pages = PdfReader(BytesIO(content)).pages
    return [(f"page {number}", page.extract_text() or "") for number, page in enumerate(pages, 1)]


def _open_zip(content: bytes) -> zipfile.ZipFile:
    archive = zipfile.ZipFile(BytesIO(content))
    if sum(item.file_size for item in archive.infolist()) > MAX_UNZIPPED_BYTES:
        raise UnreadableFile("The file is too large once unpacked.")
    return archive


def _paragraphs(xml: bytes, namespace: str) -> str:
    # A word can be split across several runs, so runs join without a space.
    return "\n".join(
        "".join(run.text or "" for run in paragraph.iter(f"{namespace}t"))
        for paragraph in ET.fromstring(xml).iter(f"{namespace}p")
    )


def _read_docx(content: bytes) -> list[tuple[str, str]]:
    with _open_zip(content) as archive:
        return [("", _paragraphs(archive.read("word/document.xml"), WORD))]


def _read_pptx(content: bytes) -> list[tuple[str, str]]:
    with _open_zip(content) as archive:
        slides = {
            int(match[1]): match[0]
            for match in (re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name) for name in archive.namelist())
            if match
        }
        return [(f"slide {number}", _paragraphs(archive.read(slides[number]), DRAWING)) for number in sorted(slides)]
