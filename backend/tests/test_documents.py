import pytest

from app import documents
from tests import files


def test_chunks_cover_the_text_once_with_a_fixed_overlap():
    words = [f"w{number}" for number in range(5000)]

    chunks = documents.chunk([["", " ".join(words)]])

    step = documents.CHUNK_WORDS - documents.OVERLAP_WORDS
    assert max(len(chunk.text.split()) for chunk in chunks) == documents.CHUNK_WORDS
    assert [chunk.text.split()[0] for chunk in chunks] == words[: step * len(chunks) : step]
    assert chunks[-1].text.split()[-1] == words[-1]
    assert sum(len(chunk.text.split()) for chunk in chunks) < len(words) * 1.3


def test_chunks_know_which_pages_they_came_from():
    pages = [[f"page {number}", "word " * 200] for number in range(1, 4)]

    assert [chunk.label for chunk in documents.chunk(pages)] == ["pages 1-2", "pages 2-3"]


def test_pdf_pages_are_labelled_and_empty_ones_left_out():
    assert documents.extract(files.pdf("First", "", "Third"), "notes.PDF") == [["page 1", "First"], ["page 3", "Third"]]


def test_docx_words_split_across_runs_stay_whole():
    content = files.docx(["Photo", "synthesis"], ["Next paragraph"])

    assert documents.extract(content, "a.docx") == [["", "Photosynthesis Next paragraph"]]


def test_slides_are_read_in_order():
    content = files.pptx({10: "ten", 2: "two", 1: "one"})

    assert documents.extract(content, "a.pptx") == [["slide 1", "one"], ["slide 2", "two"], ["slide 10", "ten"]]


@pytest.mark.parametrize(
    "content, name, reason",
    [
        (b"hello", "notes.txt", "Only PDF, DOCX and PPTX"),
        (b"not a pdf", "notes.pdf", "damaged"),
        (b"not a zip", "notes.docx", "damaged"),
        (files.pdf(""), "scan.pdf", "OCR"),
        (b"0" * (documents.MAX_FILE_BYTES + 1), "big.pdf", "larger than 15 MB"),
        (files.docx(["0" * (documents.MAX_UNZIPPED_BYTES + 1)]), "bomb.docx", "once unpacked"),
    ],
)
def test_unreadable_files_say_why(content, name, reason):
    with pytest.raises(documents.UnreadableFile, match=reason):
        documents.extract(content, name)
