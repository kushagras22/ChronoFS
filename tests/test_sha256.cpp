#include "test_util.hpp"
#include "util/Sha256.hpp"

using util::Sha256;

// Expected values are the published SHA-256 test vectors.
TEST(sha256_empty_input)
{
    CHECK(Sha256::hashHex("") == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
}

TEST(sha256_short_input)
{
    CHECK(Sha256::hashHex("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
}

// 56 bytes: the padding no longer fits in one 64-byte block (regression test for a buffer overflow).
TEST(sha256_padding_needs_second_block)
{
    CHECK(Sha256::hashHex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq") ==
          "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
}

TEST(sha256_one_million_bytes)
{
    CHECK(Sha256::hashHex(std::string(1000000, 'a')) ==
          "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
}
