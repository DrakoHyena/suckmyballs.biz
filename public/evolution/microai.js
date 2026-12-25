const MAX_U16 = 65535;
const MAX_U8 = 255;

// =======
//   U16
// =======

class MicroAIU16Schema {
    constructor(arr) {
        this.bitTotal = 0;
        this.validateArr(arr);
        this.bitKey = arr;
    }

    validateArr(arr) {
        let total = 0;
        for (const bits of arr) {
            if (!Number.isInteger(bits) || bits <= 0) {
                throw new Error(`MicroAIU16Schema bit width must be a positive integer (got ${bits})`);
            }
            total += bits;
        }
        if (total !== 16) {
            throw new Error(`MicroAIU16Schema total isnt equal to 16 (${total})`)
        }
        this.bitTotal = total;
    }

    pack(arr) {
        let v = 0;
        for (let i = 0; i < this.bitKey.length; i++) {
            const bits = this.bitKey[i];
            v = (v << bits) | (arr[i] & ((1 << bits) - 1));
        }
        return v;
    }

    unpack(v) {
        const out = new Array(this.bitKey.length)
        for (let i = this.bitKey.length - 1; i >= 0; i--) {
            const bits = this.bitKey[i];
            out[i] = v & ((1 << bits) - 1);
            v >>>= bits;
        }
        return out;
    }
}

class MicroAIU16Renderer {
    constructor(inputSchema, outputSchema) {
        if (!(inputSchema instanceof MicroAIU16Schema) || !(outputSchema instanceof MicroAIU16Schema)) {
            throw new TypeError("Schemas must be instances of MicroAIU16Schema");
        }
        this.inputSchema = inputSchema
        this.outputSchema = outputSchema
        this.inputKeyArr = inputSchema.bitKey;
        this.outputKeyArr = outputSchema.bitKey;

        this.data = new Uint16Array(MAX_U16 + 1);
    }

    write(inputArr, outputArr, replace) {
        let s = performance.now();

        const input = this.inputSchema.pack(inputArr)
        const output = this.outputSchema.pack(outputArr);
        if (output === 0) {
            console.warn("Skipping blank output frame")
            return false;
        }
        if (!replace && this.data[input]) {
            console.warn("Skipping used output frame")
            return false
        }

        this.data[input] = output

        this._log(`Added frame in ${performance.now() - s}ms`);
        return true;
    }

    renderModel(fillDeadspace = false) {
        let s = performance.now();
        let model;

        if (!fillDeadspace) {
            const out = new Uint16Array(this.data.length);
            let i = 0;
            for (const num of this.data) if (num) out[i++] = num;
            if (!i) throw new Error("Cannot render empty model");
            model = new Uint8Array(out.buffer, 0, i * 2).toBase64();
        } else {
            const out = this.data.slice();
            const dims = this.inputKeyArr.length;
            const mins = new Array(dims).fill(Infinity);
            const maxs = new Array(dims).fill(-Infinity);
            const queue = new Uint16Array(out.length);
            let tail = 0;

            // fill queue and find bounds
            for (let idx = 0; idx < out.length; idx++) {
                if (out[idx] === 0) continue;
                queue[tail++] = idx;

                const coords = this.inputSchema.unpack(idx);
                for (let f = 0; f < dims; f++) {
                    if (coords[f] < mins[f]) mins[f] = coords[f];
                    if (coords[f] > maxs[f]) maxs[f] = coords[f];
                }
            }

            if (tail === 0) {
                throw new Error("Cannot render empty model");
            }

            // Ripple outward to fill dead space
            let head = 0;
            while (head < tail) {
                const idx = queue[head++];
                const val = out[idx];
                const coords = this.inputSchema.unpack(idx);

                for (let f = 0; f < dims; f++) {
                    const orig = coords[f];

                    if (orig > mins[f]) {
                        coords[f] = orig - 1;
                        const next = this.inputSchema.pack(coords);
                        if (out[next] === 0) {
                            out[next] = val;
                            queue[tail++] = next;
                        }
                    }

                    if (orig < maxs[f]) {
                        coords[f] = orig + 1;
                        const next = this.inputSchema.pack(coords);
                        if (out[next] === 0) {
                            out[next] = val;
                            queue[tail++] = next;
                        }
                    }

                    coords[f] = orig;
                }
            }
            model = (new Uint8Array(out.buffer, out.byteOffset, out.byteLength)).toBase64();
        }

        this._log(`Rendered model in ${performance.now() - s}ms`);
        return model;
    }

    // Full models are lossy bc deadspace is removed
    // Indexing is implicit so we need to save deadspace to retrain
    renderPartial() {
        let s = performance.now();

        const model = (new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.length * 2)).toBase64();

        this._log(`Rendered partial model in ${performance.now() - s}ms`);

        return model
    }

    loadPartial(str) {
        let s = performance.now();

        if (typeof str !== "string") {
            throw new TypeError("Serialized data must be a string");
        }

        this.data.fill(0);
        str = str.trim();
        if (str.length === 0) return;

        const target = new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.byteLength);
        const { read, written } = target.setFromBase64(str, { lastChunkHandling: "strict" });

        if (read !== str.length) {
            throw new RangeError("Data exceeds capacity");
        }
        if (written % 2 !== 0) {
            throw new Error("Invalid u16 byte length");
        }

        this._log(`Loaded model in ${performance.now() - s}ms`)
    }

    _log(s) {
        // return
        console.log("[MicroAIU16Renderer]", s)
    }
}

class MicroAIU16Player {
    constructor(inputSchema, outputSchema) {
        if (!(inputSchema instanceof MicroAIU16Schema) || !(outputSchema instanceof MicroAIU16Schema)) {
            throw new TypeError("Schemas must be instances of MicroAIU16Schema");
        }
        this.inputSchema = inputSchema;
        this.outputSchema = outputSchema;
        this.inputKeyArr = inputSchema.bitKey;
        this.outputKeyArr = outputSchema.bitKey;

        this.data = new Uint16Array(0);
        this.scalar = 0;
    }

    run(inputArr) {
        if (this.scalar === 0) {
            throw new Error("You must load a model before running one")
        }
        return this.outputSchema.unpack(this.data[(this.inputSchema.pack(inputArr) * this.scalar) | 0]);
    }


    loadModel(str) {
        const s = performance.now();

        if (typeof str !== "string") {
            throw new TypeError("Serialized data must be a string");
        }

        str = str.trim();
        if (str.length === 0) {
            throw new Error("Cannot load empty models")
        }

        const bytes = Uint8Array.fromBase64(str, { lastChunkHandling: "strict" });
        if (bytes.byteLength % 2 !== 0) {
            throw new Error("Cannot load model with invalid bytelength");
        }

        const count = bytes.byteLength / 2;
        if (count > MAX_U16 + 1) {
            throw new Error("Cannot load oversized models");
        }

        this.data = new Uint16Array(bytes.buffer, bytes.byteOffset, count);
        this.scalar = count / (MAX_U16 + 1);

        this._log(`Loaded model in ${performance.now() - s}ms`);
    }

    _log(s) {
        // return
        console.log("[MicroAIU16Player]", s);
    }
}

// ======
//   U8
// ======

// U8 TRANLATION OF U16 MODEL
class MicroAIU8Schema {
    constructor(arr) {
        this.bitTotal = 0;
        this.validateArr(arr);
        this.bitKey = arr;
    }

    validateArr(arr) {
        let total = 0;
        for (const bits of arr) {
            if (!Number.isInteger(bits) || bits <= 0) {
                throw new Error(`MicroAIU8Schema bit width must be a positive integer (got ${bits})`);
            }
            total += bits;
        }
        if (total !== 8) {
            throw new Error(`MicroAIU8Schema total isnt equal to 8 (${total})`)
        }
        this.bitTotal = total;
    }

    pack(arr) {
        let v = 0;
        for (let i = 0; i < this.bitKey.length; i++) {
            const bits = this.bitKey[i];
            v = (v << bits) | (arr[i] & ((1 << bits) - 1));
        }
        return v;
    }

    unpack(v) {
        const out = new Array(this.bitKey.length)
        for (let i = this.bitKey.length - 1; i >= 0; i--) {
            const bits = this.bitKey[i];
            out[i] = v & ((1 << bits) - 1);
            v >>>= bits;
        }
        return out;
    }
}

class MicroAIU8Renderer {
    constructor(inputSchema, outputSchema) {
        if (!(inputSchema instanceof MicroAIU8Schema) || !(outputSchema instanceof MicroAIU8Schema)) {
            throw new TypeError("Schemas must be instances of MicroAIU8Schema");
        }
        this.inputSchema = inputSchema;
        this.outputSchema = outputSchema;
        this.inputKeyArr = inputSchema.bitKey;
        this.outputKeyArr = outputSchema.bitKey;

        this.data = new Uint8Array(MAX_U8 + 1);
    }

    write(inputArr, outputArr, replace) {
        let s = performance.now();

        const input = this.inputSchema.pack(inputArr);
        const output = this.outputSchema.pack(outputArr);
        if (output === 0) {
            console.warn("Skipping blank output frame");
            return false;
        }
        if (replace && this.data[input]) {
            console.warn("Skipping used output frame");
            return false;
        }

        this.data[input] = output;

        this._log(`Added frame in ${performance.now() - s}ms`);
        return true;
    }

    renderModel(fillDeadspace = false) {
        let s = performance.now();
        let model;

        if (!fillDeadspace) {
            const out = new Uint8Array(this.data.length);
            let i = 0;
            for (const num of this.data) if (num) out[i++] = num;
            if (!i) throw new Error("Cannot render empty model");
            model = out.subarray(0, i).toBase64();
        } else {
            const out = this.data.slice();
            const dims = this.inputKeyArr.length;
            const mins = new Array(dims).fill(Infinity);
            const maxs = new Array(dims).fill(-Infinity);
            const queue = new Uint8Array(out.length);
            let tail = 0;

            // fill queue and find bounds
            for (let idx = 0; idx < out.length; idx++) {
                if (out[idx] === 0) continue;
                queue[tail++] = idx;

                const coords = this.inputSchema.unpack(idx);
                for (let f = 0; f < dims; f++) {
                    if (coords[f] < mins[f]) mins[f] = coords[f];
                    if (coords[f] > maxs[f]) maxs[f] = coords[f];
                }
            }

            if (tail === 0) {
                throw new Error("Cannot render empty model");
            }

            // Ripple outward to fill dead space
            let head = 0;
            while (head < tail) {
                const idx = queue[head++];
                const val = out[idx];
                const coords = this.inputSchema.unpack(idx);

                for (let f = 0; f < dims; f++) {
                    const orig = coords[f];

                    if (orig > mins[f]) {
                        coords[f] = orig - 1;
                        const next = this.inputSchema.pack(coords);
                        if (out[next] === 0) {
                            out[next] = val;
                            queue[tail++] = next;
                        }
                    }

                    if (orig < maxs[f]) {
                        coords[f] = orig + 1;
                        const next = this.inputSchema.pack(coords);
                        if (out[next] === 0) {
                            out[next] = val;
                            queue[tail++] = next;
                        }
                    }

                    coords[f] = orig;
                }
            }

            model = out.toBase64();
        }

        this._log(`Rendered model in ${performance.now() - s}ms`);
        return model;
    }

    // Full models are lossy bc deadspace is removed
    // Indexing is implicit so we need to save deadspace to retrain
    renderPartial() {
        let s = performance.now();

        const model = this.data.toBase64();

        this._log(`Rendered partial model in ${performance.now() - s}ms`);
        return model;
    }

    loadPartial(str) {
        let s = performance.now();

        if (typeof str !== "string") {
            throw new TypeError("Serialized data must be a string");
        }

        this.data.fill(0);
        str = str.trim();
        if (str.length === 0) return;

        const { read } = this.data.setFromBase64(str, { lastChunkHandling: "strict" });

        if (read !== str.length) {
            throw new RangeError("Data exceeds capacity");
        }

        this._log(`Loaded model in ${performance.now() - s}ms`);
    }

    _log(s) {
        // return
        console.log("[MicroAIU8Renderer]", s);
    }
}

class MicroAIU8Player {
    constructor(inputSchema, outputSchema) {
        if (!(inputSchema instanceof MicroAIU8Schema) || !(outputSchema instanceof MicroAIU8Schema)) {
            throw new TypeError("Schemas must be instances of MicroAIU8Schema");
        }
        this.inputSchema = inputSchema;
        this.outputSchema = outputSchema;
        this.inputKeyArr = inputSchema.bitKey;
        this.outputKeyArr = outputSchema.bitKey;

        this.data = new Uint8Array(0);
        this.scalar = 0;
    }

    run(inputArr) {
        if (this.scalar === 0) {
            throw new Error("You must load a model before running one");
        }
        return this.outputSchema.unpack(this.data[(this.inputSchema.pack(inputArr) * this.scalar) | 0]);
    }

    loadModel(str) {
        const s = performance.now();

        if (typeof str !== "string") {
            throw new TypeError("Serialized data must be a string");
        }

        str = str.trim();
        if (str.length === 0) {
            throw new Error("Cannot load empty models");
        }

        const bytes = Uint8Array.fromBase64(str, { lastChunkHandling: "strict" });
        if (bytes.length > MAX_U8 + 1) {
            throw new Error("Cannot load oversized models");
        }

        this.data = bytes;
        this.scalar = bytes.length / (MAX_U8 + 1);

        this._log(`Loaded model in ${performance.now() - s}ms`);
    }

    _log(s) {
        // return
        console.log("[MicroAIU8Player]", s);
    }
}

export { MicroAIU8Schema, MicroAIU8Renderer, MicroAIU8Player, MicroAIU16Schema, MicroAIU16Renderer, MicroAIU16Player }
