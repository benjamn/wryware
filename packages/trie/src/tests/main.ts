import * as assert from "assert";
import { Trie } from "../index.js";

describe("Trie", function () {
  it("can be imported", function () {
    assert.strictEqual(typeof Trie, "function");
  });

  it("can hold objects weakly", function () {
    const trie = new Trie<object>(true);
    assert.strictEqual((trie as any).weakness, true);
    const obj1 = {};
    assert.strictEqual(
      trie.lookup(obj1, 2, 3),
      trie.lookup(obj1, 2, 3),
    );
    const obj2 = {};
    assert.notStrictEqual(
      trie.lookup(1, obj2),
      trie.lookup(1, obj2, 3),
    );
    assert.strictEqual((trie as any).weak.has(obj1), true);
    assert.strictEqual((trie as any).strong.has(obj1), false);
    assert.strictEqual((trie as any).strong.get(1).weak.has(obj2), true);
    assert.strictEqual((trie as any).strong.get(1).weak.get(obj2).strong.has(3), true);
  });

  it("can disable WeakMap", function () {
    const trie = new Trie<object>(false);
    assert.strictEqual((trie as any).weakness, false);
    const obj1 = {};
    assert.strictEqual(
      trie.lookup(obj1, 2, 3),
      trie.lookup(obj1, 2, 3),
    );
    const obj2 = {};
    assert.notStrictEqual(
      trie.lookup(1, obj2),
      trie.lookup(1, obj2, 3),
    );
    assert.strictEqual(typeof (trie as any).weak, "undefined");
    assert.strictEqual((trie as any).strong.has(obj1), true);
    assert.strictEqual((trie as any).strong.has(1), true);
    assert.strictEqual((trie as any).strong.get(1).strong.has(obj2), true);
    assert.strictEqual((trie as any).strong.get(1).strong.get(obj2).strong.has(3), true);
  });

  it("can produce data types other than Object", function () {
    const symbolTrie = new Trie(true, args => Symbol.for(args.join(".")));
    const s123 = symbolTrie.lookup(1, 2, 3);
    assert.strictEqual(s123.toString(), "Symbol(1.2.3)");
    assert.strictEqual(s123, symbolTrie.lookup(1, 2, 3));
    assert.strictEqual(s123, symbolTrie.lookupArray([1, 2, 3]));
    const sNull = symbolTrie.lookup();
    assert.strictEqual(sNull.toString(), "Symbol()");

    const regExpTrie = new Trie(true, args => new RegExp("^(" + args.join("|") + ")$"));
    const rXYZ = regExpTrie.lookup("x", "y", "z");
    assert.strictEqual(rXYZ.test("w"), false);
    assert.strictEqual(rXYZ.test("x"), true);
    assert.strictEqual(rXYZ.test("y"), true);
    assert.strictEqual(rXYZ.test("z"), true);
    assert.strictEqual(String(rXYZ), "/^(x|y|z)$/");

    class Data {
      constructor(public readonly args: any[]) {}
    }
    const dataTrie = new Trie(true, args => new Data(args));
    function checkData(...args: any[]) {
      const data = dataTrie.lookupArray(args);
      assert.strictEqual(data instanceof Data, true);
      assert.notStrictEqual(data.args, args);
      assert.deepStrictEqual(data.args, args);
      assert.strictEqual(data, dataTrie.lookup(...args));
      assert.strictEqual(data, dataTrie.lookupArray(arguments));
      return data;
    }
    const datas = [
      checkData(),
      checkData(1),
      checkData(1, 2),
      checkData(2),
      checkData(2, 3),
      checkData(true, "a"),
      checkData(/asdf/i, "b", function oyez() {}),
    ];
    // Verify that all Data objects are distinct.
    assert.strictEqual(new Set(datas).size, datas.length);
  });

  it("can peek at values", function () {
    const trie = new Trie(true, (args) => args);

    const obj = {};
    assert.strictEqual(trie.peek(1, 2, 'x'), undefined);
    assert.strictEqual(trie.peek(1, 2, obj), undefined);
    assert.strictEqual(trie.peekArray([1, 2, 'x']), undefined);
    assert.strictEqual(trie.peekArray([1, 2, obj]), undefined);
    // peek/peekArray should not create anything on its own
    assert.strictEqual(trie['weak'], undefined);
    assert.strictEqual(trie['strong'], undefined);
    assert.strictEqual(trie['data'], undefined);

    const data1 = trie.lookup(1, 2, 'x');
    const data2 = trie.lookup(1, 2, obj);

    assert.strictEqual(trie.peek(1, 2, 'x'), data1);
    assert.strictEqual(trie.peek(1, 2, obj), data2);
    assert.strictEqual(trie.peekArray([1, 2, 'x']), data1);
    assert.strictEqual(trie.peekArray([1, 2, obj]), data2);
  });

  describe("can remove values", function () {
    it("will remove values", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.remove(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
    });

    it("removing will return the value", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2, "x");
      assert.strictEqual(trie.remove(1, 2, "x"), data);
    });

    it("will remove empty parent nodes", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1, 2, "x"), true);
      assert.strictEqual(trie.remove(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will not remove parent nodes with other children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      const data = trie.lookup(1, 2);
      trie.remove(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
      assert.strictEqual(trie.peek(1, 2), data);
    });

    it("will remove data, not the full node, if a node still has children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1, 2, "x");
      trie.remove(1, 2);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.strictEqual(trie.peek(1, 2, "x"), data);
    });

    it("will remove direct children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1);
      trie.remove(1);
      assert.strictEqual(trie.peek(1), undefined);
    });

    it("will remove nodes from WeakMaps", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};
      const data = trie.lookup(1, obj, "x");
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.strictEqual(trie.remove(1, obj, "x"), data);
      assert.strictEqual(trie.peek(1, obj, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, obj), false);
    });

    it("will not remove nodes if they contain an (even empty) WeakMap", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      const data = trie.lookup(1, 2, "x");
      trie.lookup(1, obj);
      trie.remove(1, obj);

      assert.strictEqual(trie.peek(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.equal(pathExistsInTrie(trie, 1, 2), true);
      assert.strictEqual(trie.remove(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
    });

    it("will remove subtrees at specific paths", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      trie.lookup(1, 3);

      assert.equal(trie.removeAt(1), true);
      assert.equal(trie.peek(1, 2), undefined);
      assert.equal(trie.peek(1, 3), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove subtrees at intermediate paths", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.lookup(1, 2, "y");

      assert.equal(trie.removeAt(1, 2), true);
      assert.equal(trie.peek(1, 2, "x"), undefined);
      assert.equal(trie.peek(1, 2, "y"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
    });

    it("will remove subtrees with weak maps", () => {
      const trie = new Trie(true, (args) => args);
      const key = {};

      trie.lookup(1, key, "x");
      trie.lookup(1, key, "y");

      assert.equal(trie.removeAt(1, key), true);
      assert.equal(trie.peek(1, key, "x"), undefined);
      assert.equal(trie.peek(1, key, "y"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, key), false);
    });

    it("will not remove other parents that share a child", () => {
      const trie = new Trie(true, (args) => args);
      const key = {};

      trie.lookup(1, key, "x");
      const data = trie.lookup(2, key, "y");

      assert.equal(trie.removeAt(1, key), true);
      assert.equal(trie.peek(1, key, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, key), false);
      assert.strictEqual(trie.peek(2, key, "y"), data);
    });

    it("will not remove other siblings", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1, 3);

      assert.equal(trie.removeAt(1, 2), true);
      assert.equal(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.strictEqual(trie.peek(1, 3), data);
    });

    it("will not remove parents with data in the path", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1);

      assert.equal(trie.removeAt(1, 2), true);
      assert.equal(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.strictEqual(trie.peek(1), data);
    });

    it("will return false when path does not contain a value", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);

      assert.equal(trie.removeAt(1, 2, 3), false);
      assert.equal(trie.removeAt(1, 3), false);
      assert.equal(trie.removeAt(2, 3), false);
    });

    it("will not modify existing paths when the path does not exist", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2);

      assert.equal(trie.removeAt(1, 2, 3), false);
      assert.equal(trie.removeAt(1, 3), false);
      assert.strictEqual(trie.peek(1, 2), data);
      assert.equal(pathExistsInTrie(trie, 1, 2), true);
    });

    it("will remove data on the node at the given path", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1);
      trie.lookup(1, 2);

      assert.equal(trie.removeAt(1), true);
      assert.equal(trie.peek(1), undefined);
      assert.equal(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove leaf nodes", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");

      assert.equal(trie.removeAt(1, 2, "x"), true);
      assert.equal(trie.peek(1, 2, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove empty parent nodes", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.lookup(1, 2, "y");

      assert.equal(trie.removeAt(1, 2), true);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will not remove parent nodes that contain an (even empty) WeakMap", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      trie.lookup(1, obj, "x");

      assert.equal(trie.removeAt(1, obj), true);
      assert.equal(trie.peek(1, obj, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, obj), false);
      // A WeakMap's size can't be checked, so the parent is kept, matching
      // the behavior of `remove`.
      assert.equal(pathExistsInTrie(trie, 1), true);
    });

    it("will return false when removing the same path twice", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);

      assert.equal(trie.removeAt(1), true);
      assert.equal(trie.removeAt(1), false);
    });

    it("will not create anything when the path does not exist", () => {
      const trie = new Trie(true, (args) => args);

      assert.equal(trie.removeAt(1, 2), false);
      assert.equal(trie.removeAt({}, 2), false);
      assert.equal(trie["weak"], undefined);
      assert.equal(trie["strong"], undefined);
      assert.equal(trie["data"], undefined);
    });

    it("will create fresh data on lookup after removal", () => {
      let calls = 0;
      const trie = new Trie(true, (args) => {
        calls++;
        return args;
      });

      const data = trie.lookup(1, 2);
      assert.equal(calls, 1);

      assert.equal(trie.removeAt(1), true);

      const newData = trie.lookup(1, 2);
      assert.equal(calls, 2);
      assert.notStrictEqual(newData, data);
      assert.deepStrictEqual(newData, [1, 2]);
    });

    it("will remove the entire trie when called with no arguments", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      trie.lookup();
      trie.lookup(1, 2);
      trie.lookup(obj, "x");

      assert.equal(trie.removeAt(), true);
      assert.equal(trie.peek(), undefined);
      assert.equal(trie.peek(1, 2), undefined);
      assert.equal(trie.peek(obj, "x"), undefined);
    });

    it("will return false when called with no arguments on an empty trie", () => {
      const trie = new Trie(true, (args) => args);

      assert.equal(trie.removeAt(), false);
    });

    it("removeAtArray works with arrays", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      const data = trie.lookup(1, 3);

      assert.equal(trie.removeAtArray([1, 2]), true);
      assert.equal(trie.peek(1, 2, "x"), undefined);
      assert.strictEqual(trie.peek(1, 3), data);
      assert.equal(trie.removeAtArray([1, 2]), false);
    });

    it("will remove subtrees keyed by objects when WeakMap is disabled", () => {
      const trie = new Trie(false, (args) => args);
      const obj = {};

      trie.lookup(1, obj, "x");
      const data = trie.lookup(1, 2);

      assert.equal(trie.removeAt(1, obj), true);
      assert.equal(trie.peek(1, obj, "x"), undefined);
      assert.equal((trie as any).strong.get(1).strong.has(obj), false);
      assert.strictEqual(trie.peek(1, 2), data);
    });

    it("will remove subtrees keyed by null, undefined, and functions", () => {
      const trie = new Trie(true, (args) => args);
      const fn = () => {};

      trie.lookup(null, "x");
      trie.lookup(undefined, "x");
      trie.lookup(fn, "x");

      assert.equal(trie.removeAt(null), true);
      assert.equal(trie.peek(null, "x"), undefined);
      assert.notStrictEqual(trie.peek(undefined, "x"), undefined);

      assert.equal(trie.removeAt(undefined), true);
      assert.equal(trie.peek(undefined, "x"), undefined);

      assert.equal(trie.removeAt(fn), true);
      assert.equal(trie.peek(fn, "x"), undefined);
    });
  });

  function pathExistsInTrie(trie: Trie<unknown>, ...path: any[]) {
    return (
      path.reduce((node: Trie<unknown> | undefined, key: any) => {
        const map: Trie<unknown>["weak" | "strong"] =
          // not the full  implementation but enough for a test
          trie["weakness"] && typeof key === "object"
            ? node?.["weak"]
            : node?.["strong"];

        return map?.get(key);
      }, trie) !== undefined
    );
  }
});
