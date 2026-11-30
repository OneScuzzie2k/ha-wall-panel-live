//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

const icons = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  wifi: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1"/>',
  light: '<path d="M9 18h6m-5 4h4M8 14a6 6 0 1 1 8 0l-1 2H9z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8-1m-4 9v2"/>',
  curtains: '<path d="M3 4h18M4 5v15h6V5m10 0v15h-6V5M7 6v11m10-11v11"/>',
  camera: '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3"/><path d="m7 6 2-3h6l2 3"/>',
  scene: '<path d="M20 15a8 8 0 0 1-11-11 9 9 0 1 0 11 11Z"/><path d="M17 3v6m-3-3h6"/>',
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',
  climate: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z"/><path d="M12 11v7"/>',
  humidity: '<path d="M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
  sunlight: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  blinds: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18"/>',
  rooms: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h9"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.6l6.2-.9z"/>',
  arrow: '<path d="M6 18 18 6M8 6h10v10"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  power: '<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',
  fountain: '<path d="M3 17h18l-3 5H6zM12 17V7m0 4C6 2 3 8 4 11m8 0c6-9 9-3 8 0M12 7c-4-6-5-3-5-1m5 1c4-6 5-3 5-1"/>',
  av: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4m-2-14 5 3-5 3z"/>',
  zones: '<rect x="2" y="3" width="14" height="12" rx="3"/><path d="M7 19h11a3 3 0 0 0 3-3V8M7 7h5m-5 4h3"/><circle cx="18" cy="20" r="1"/>',
  dartboard: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="6"/><circle cx="11" cy="13" r="2.5"/><path d="m11 13 9-9m-3 0 3-3v4l3 1-3 2-3-1z"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.home}</svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const safeLink = value => {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

function controlArtwork(item,state) {
    const attrs=state?.attributes || {};
    const on=state?.state==='on';
    const position=Math.max(0,Math.min(100,attrs.current_position ?? (state?.state==='closed'?0:100)));
    let drawing;
    if(item.type==='light') drawing=`<g class="bulb-rays" opacity="${on?1:0}"><path d="M40 6V1M15 16l-4-4m58 4 4-4M8 40H2m76 0h-6"/></g><path class="bulb-glass" d="M27 57c0-11-10-12-10-27a23 23 0 0 1 46 0c0 15-10 16-10 27z"/><path d="M28 64h24m-23 6h22m-18 6h14M33 55l-5-20 12 7 12-7-5 20"/>`;
    else if(item.type==='lock') drawing=`<rect class="lock-body" x="17" y="35" width="46" height="39" rx="9"/><path class="lock-shackle" d="${state?.state==='locked'?'M25 35V22a15 15 0 0 1 30 0v13':'M25 35V22a15 15 0 0 1 30-3'}"/><circle cx="40" cy="52" r="3"/><path d="M40 55v6"/>`;
    else if(/curtain/i.test(item.label)) {
      const width=9+(100-position)*.23;
      drawing=`<path d="M6 10h68M9 15v58m62-58v58"/><path class="curtain-fabric" d="M10 15h${width}v55H10zM${70-width} 15h${width}v55H${70-width}z"/><path opacity=".45" d="M15 18v48m50-48v48"/>`;
    } else drawing=`<rect class="window-glass" x="12" y="8" width="56" height="65" rx="4"/><path opacity=".35" d="M40 9v63M13 43h54"/><svg x="13" y="10" width="54" height="${Math.max(4,(100-position)*.6)}" viewBox="0 0 54 ${Math.max(4,(100-position)*.6)}" overflow="hidden"><path class="blind-shade" d="M0 0h54v65H0z"/>${Array.from({length:11},(_,i)=>`<path d="M0 ${i*6}h54" opacity=".35"/>`).join('')}</svg><path d="M10 8h60M73 12v37m-2 0h4"/>`;
    const rgb=(Array.isArray(attrs.rgb_color)?attrs.rgb_color:[255,213,148]).slice(0,3).map(n=>Math.max(0,Math.min(255,Number(n)||0)));
    return `<span class="control-art ${item.type==='light' && on?'illuminated':''}" style="--bulb-colour:rgb(${rgb.join(',')})" aria-hidden="true"><svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg></span>`;
  }
function sourceArtwork(source) {
    const apple=/Apple/i.test(source), sky=/Sky/i.test(source), ps=/PS5|Playstation/i.test(source), xbox=/Xbox/i.test(source);
    return `<svg class="source-artwork" viewBox="0 0 180 90" role="img" aria-label="${escapeHtml(source)} device">${apple ? '<rect x="37" y="17" width="106" height="61" rx="15" fill="#111a1b" stroke="#89928d"/><text x="90" y="55" fill="#e4e7df" font-size="22" font-family="sans-serif" text-anchor="middle">tv</text><circle cx="132" cy="66" r="2" fill="#9dd5ab"/>' : sky ? '<rect x="26" y="52" width="128" height="25" rx="8" fill="#bfc9cd"/><path d="M40 62h60" stroke="#65777c"/><text x="90" y="42" fill="#b4d1ff" font-size="40" font-family="sans-serif" font-style="italic" text-anchor="middle">sky</text>' : ps ? '<path d="M74 10 96 12 102 77H64z" fill="#e3e8e5"/><path d="M82 13h8l5 64H76z" fill="#18252c"/><path d="M109 52q10-15 23 0l13 23q2 8-6 8l-10-8h-17l-8 8q-10 0-6-10z" fill="#cfd8d5"/><path d="M111 62v12m-6-6h12" stroke="#394c51"/><circle cx="132" cy="66" r="3" fill="#537a91"/>' : xbox ? '<rect x="51" y="9" width="51" height="70" rx="4" fill="#17201b" stroke="#6d8271"/><ellipse cx="77" cy="12" rx="22" ry="5" fill="#5d9c53"/><circle cx="125" cy="53" r="26" fill="#569d61"/><path d="m107 33 36 40m0-40-36 40" stroke="#d5e6d5" stroke-width="5"/>' : '<rect x="30" y="10" width="120" height="65" rx="7" fill="#30424a" stroke="#a1b4b7"/><path d="M72 83h36m-18-9v9" stroke="#a1b4b7" stroke-width="4"/><path d="m80 29 23 15-23 15z" fill="#b5d0b2"/>'}</svg>`;
  }

const domains=new Set(['light','cover','climate','media_player','camera','lock','switch','scene']);
const unavailable=s=>!s || ['unavailable','unknown'].includes(s.state);
const entityType=s=>s.entity_id.split('.')[0];
const label=s=>s.attributes.friendly_name || s.entity_id.split('.').slice(1).join('.').replaceAll('_',' ');
function roomModel(hass,registry,config={}) {
  const devices=new Map(registry.devices.map(d=>[d.id,d]));
  const entries=new Map(registry.entities.map(e=>[e.entity_id,e]));
  const rooms=registry.areas.map(a=>({id:a.area_id,name:a.name,controls:[],sensors:[]}));
  const assign=(state,room)=>{
    const type=entityType(state),entry=entries.get(state.entity_id);
    if(entry?.disabled_by || entry?.hidden_by || entry?.entity_category || config.hidden_entities?.includes(state.entity_id))return;
    if(type==='sensor' && ['temperature','humidity','illuminance'].includes(state.attributes.device_class)) room.sensors.push(state.entity_id);
    if(domains.has(type)) room.controls.push(state.entity_id);
  };
  for(const state of Object.values(hass.states)) {
    const entry=entries.get(state.entity_id);
    const override=config.entity_rooms?.[state.entity_id];
    const area=override || entry?.area_id || devices.get(entry?.device_id)?.area_id;
    const room=rooms.find(r=>r.id===area || r.name===area);
    if(room)assign(state,room);
  }
  for(const override of config.rooms || []) {
    let room=rooms.find(r=>r.id===override.area || r.name===override.name);
    if(!room){room={id:override.id || override.name,name:override.name,controls:[],sensors:[]};rooms.push(room);}
    if(override.entities)room.controls=override.entities.filter(id=>hass.states[id] && domains.has(entityType(hass.states[id])));
    if(override.sensors)room.sensors=override.sensors.filter(id=>hass.states[id]);
    room.groups=override.groups || [];
    room.cameras=override.cameras || [];
    room.off_entities=override.off_entities;
    room.temperature_from_climate=override.temperature_from_climate;
    room.layout=override.layout;
    room.audio=override.audio;
    room.video=override.video;
    room.morning_radio=override.morning_radio;
    room.watch_sources=override.watch_sources;
    room.watch_labels=override.watch_labels;
    room.featured_switch=override.featured_switch;
  }
  return rooms.filter(r=>(r.controls.length || r.sensors.length || r.groups?.length || r.cameras?.length) && (!config.include_rooms || config.include_rooms.includes(r.name) || config.include_rooms.includes(r.id))).sort((a,b)=>a.name.localeCompare(b.name));
}
function roomReadings(room,states) {
  const result={};
  for(const id of room.sensors || []) {
    const s=states[id],kind=s?.attributes?.device_class;
    if(!unavailable(s) && Number.isFinite(Number(s.state)) && result[kind]===undefined)result[kind]={value:Number(s.state),unit:s.attributes.unit_of_measurement || ''};
  }
  if(!result.temperature && room.temperature_from_climate!==false)for(const id of room.controls){const s=states[id];if(s && entityType(s)==='climate' && !unavailable(s) && Number.isFinite(s.attributes.current_temperature)){result.temperature={value:s.attributes.current_temperature,unit:s.attributes.temperature_unit || '°C'};break;}}
  const lights=room.controls.filter(id=>id.startsWith('light.'));
  result.lights={total:lights.length,on:lights.filter(id=>states[id]?.state==='on').length};
  result.playing=room.controls.some(id=>id.startsWith('media_player.') && states[id]?.state==='playing');
  return result;
}
function supportsLightSettings(state) {
  return !unavailable(state) && (state.attributes.supported_color_modes || []).some(mode=>!['onoff','unknown'].includes(mode));
}
function lastClimateMode(state,saved) {
  const modes=state.attributes.hvac_modes || [];
  return saved && modes.includes(saved) && saved!=='off'?saved:modes.includes('auto')?'auto':modes.find(m=>m!=='off');
}
function loadPreferences(storage,key) {
  try {const p=JSON.parse(storage.getItem(key));return p && typeof p==='object' && !Array.isArray(p)?p:{};}catch{return {};}
}
function bellChanged(before,after) {
  if(unavailable(before) || unavailable(after) || before.state===after.state)return false;
  return after.entity_id.startsWith('event.') ? !after.attributes.event_type || /ring|press|doorbell/i.test(after.attributes.event_type) : ['on','ringing','pressed'].includes(after.state);
}
function escapedWifi(ssid) {return String(ssid).replace(/[\\;,:\"]/g,'\\$&');}
function mediaRoleState(state,role,room={}) {
  const attrs=state.attributes || {};
  if(!role || (!attrs.watch_sources && !attrs.listen_sources))return state;
  const kind=role==='video'?'watch':'listen';
  const sources=(attrs[`${kind}_sources`] || []).filter(s=>s.visible_in_home_assistant!==false && (kind!=='watch' || !room.watch_sources || room.watch_sources.includes(s.name)));
  const mode=kind==='watch' && !sources.length?'unavailable':attrs.selected_source_kind && attrs.selected_source_kind!==kind?'off':state.state;
  return {...state,state:mode,attributes:{...attrs,source_list:sources.map(s=>s.name)}};
}
function playbackVisible(state){
  return !unavailable(state) && (['playing','paused','buffering'].includes(state.state) || state.state==='on' && Boolean(state.attributes.source || state.attributes.active_source_name || state.attributes.media_title));
}
function playbackWithCompanion(state,companion){
  if(unavailable(state) || ['off','standby'].includes(state.state) || unavailable(companion))return state;
  const attrs={...state.attributes};
  for(const key of ['media_title','media_artist','media_album_name','media_series_title','media_season','media_episode','media_channel','entity_picture','media_image_url','media_image_url_local'])if(companion.attributes[key])attrs[key]=companion.attributes[key];
  return {...state,state:['playing','paused','buffering'].includes(companion.state)?companion.state:state.state,attributes:attrs};
}

const DOORBELL_EVENT = 'wall_panel_doorbell';

// Both real entity changes and the backend test use this controller. A second
// ring extends the viewing time without losing the room behind the overlay.
function createDoorbellController({show, hide, schedule=setTimeout, cancel=clearTimeout}) {
  let timer;
  return {
    ring(camera, seconds=20) {
      if (!camera) throw new Error('Select a doorbell camera in screen settings first.');
      if (timer !== undefined) cancel(timer);
      show(camera);
      timer=schedule(() => {timer=undefined;hide();}, Math.max(5,Math.min(120,Number(seconds)||20))*1000);
    },
    close() {if(timer!==undefined)cancel(timer);timer=undefined;hide();},
    dispose() {if(timer!==undefined)cancel(timer);timer=undefined;}
  };
}

// The approved preview's layout and visual components. Device IDs and room
// assignments are supplied by private HA configuration, never by this file.
const rgbFromHue=(h,s=1,v=1)=>{
  h=((h%360)+360)%360;const x=1-Math.abs((h/60)%2-1);
  return (h<60?[1,x,0]:h<120?[x,1,0]:h<180?[0,1,x]:h<240?[0,x,1]:h<300?[x,0,1]:[1,0,x]).map(c=>Math.round((1-s+c*s)*v*255));
};
function roomNamePattern(value){return String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function colourHSV(rgb=[255,208,145]){
  if(!Array.isArray(rgb) || rgb.length<3)rgb=[255,208,145];
  const [r,g,b]=rgb.map(n=>n/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  return {h:d?((max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60):0,s:max?d/max:0,v:max};
}
function coverStatus(state,position){
  if(state==='opening')return 'Opening…';
  if(state==='closing')return 'Closing…';
  if(state==='closed' || position===0)return 'Closed';
  return Number.isFinite(position)?`${position}% open`:state;
}
const approvedDesign={
  lightingGroup(room){return {id:`lights:${room.id}`,name:room.layout==='garden'?'Outside Lights':`${room.name} Lights`,type:'light',entities:room.controls.filter(id=>id.startsWith('light.')),fixtures:true};},
  mediaImage(state){return playbackVisible(state)?safeLink(state.attributes.entity_picture || state.attributes.media_image_url || state.attributes.media_image_url_local):'';},
  lightName(name){
    const room=this.rooms.find(room=>room.id===this.roomId)?.name;
    if(!room || !name.toLowerCase().startsWith(`${room.toLowerCase()} `))return name;
    const shortName=name.slice(room.length+1);
    return /^lights?$/i.test(shortName)?name:shortName;
  },
  mediaArt(state){const url=this.mediaImage(state);return url&&playbackVisible(state)?`<img class="tile-media-image" src="${html(url)}" alt=""><span class="tile-media-fade"></span>`:'';},
  card(item,extra='',detailOverride){
    const s=this.itemState(item),a=s.attributes || {},type=item.type,visualType=type==='cover'?'blinds':type==='media_player'?(item.role==='video'?'av':'audio'):type;
    const active=(['light','switch'].includes(type)&&s.state==='on') || (type==='media_player'&&s.state==='playing') || (type==='climate'&&!['off','unknown','unavailable'].includes(s.state)) || (type==='lock'&&s.state==='unlocked');
    const modes=a.supported_color_modes || [],colour=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m));
    let detail=s.state.replaceAll('_',' '),status=null;
    if(type==='light'){status=s.state==='on'?(Number.isFinite(a.brightness)?`${Math.round(a.brightness/2.55)}%`:'On'):'Off';detail=item.fixtures?`${item.entities.filter(id=>this.state(id)?.state==='on').length} on · Brightness & colour`:colour?(modes.includes('rgbw')?'Dimming · RGBW':'Dimming · Colour'):supportsLightSettings(s)?'Dimmable':'On / off';}
    if(type==='cover')detail=coverStatus(s.state,a.current_position);
    if(type==='climate'){status=({heat:'Heating',cool:'Cooling',auto:'Auto',heat_cool:'Auto',dry:'Dry',fan_only:'Fan',off:'Off'})[s.state] || s.state;detail=`Room ${a.current_temperature ?? '—'}° · Set ${a.temperature ?? '—'}°`;}
    if(type==='lock' || type==='switch'){status=s.state[0]?.toUpperCase()+s.state.slice(1);detail=type==='lock'?status:'';if(type==='lock')status=null;}
    if(type==='media_player')detail=playbackVisible(s)?a.media_title || a.source || '':visualType==='av' && !a.source_list?.length?'No sources configured':'';
    const glyph=item.icon || (/fountain/i.test(item.name)?'fountain':visualType==='audio'?'music':visualType==='switch'?'power':visualType==='lock'?(s.state==='locked'?'lock':'unlock'):visualType);
    const art=['light','cover','lock'].includes(type)?controlArtwork({type:visualType,label:item.name},s):type==='climate'?`<span class="temperature-art">${html(a.current_temperature ?? '—')}<small>°</small></span>`:item.icon==='dartboard'?`<span class="feature-art dartboard-art">${icon('dartboard')}</span>`:/fountain/i.test(item.name)?'<span class="feature-art water-art"><i></i><i></i><i></i></span>':'';
    if(type==='light'){
      if(item.fixtures){
        const bulbs=item.entities.map(id=>{
          const lamp=this.state(id), name=this.config.entity_names?.[id] || (lamp?label(lamp):id);
          return `<button class="fixture-bulb" data-item="${html(id)}" aria-label="${html(name)}" aria-pressed="${lamp?.state==='on'}" ${unavailable(lamp)?'disabled':''}>${controlArtwork({type:'light'},lamp)}<span class="light-name">${html(this.lightName(name))}</span></button>`;
        }).join('');
        return `<div class="tile type-light icon-light-card fixture-overview ${active?'active':''} ${extra}"><button class="fixture-open" data-item="${html(item.id)}" aria-label="Open ${html(item.name)} controls"></button><div class="fixture-bulbs">${bulbs}</div></div>`;
      }
      return `<button class="tile type-light icon-light-card state-${html(s.state)} ${active?'active':''} ${extra}" data-item="${html(item.id)}" aria-label="${html(item.name)}: ${html(s.state)}" aria-pressed="${active}" ${unavailable(s)?'disabled':''}>${art}<span class="light-name">${html(this.lightName(item.name))}</span></button>`;
    }
    const fixtures=item.fixtures?`<span class="fixture-summary">${item.entities.map(id=>{const light=this.state(id),on=light?.state==='on',name=this.config.entity_names?.[id] || (light?label(light):id);return `<span class="fixture-summary-row ${on?'on':''} ${unavailable(light)?'unavailable':''}"><i></i><span>${html(name.replace(new RegExp('^'+roomNamePattern(this.rooms.find(r=>r.id===this.roomId)?.name || '')+'\\s*','i'),''))}</span><small>${unavailable(light)?'Unavailable':on?Number.isFinite(light.attributes.brightness)?`${Math.round(light.attributes.brightness/2.55)}%`:'On':'Off'}</small></span>`;}).join('')}</span>`:'';
    return `<button class="tile type-${visualType} state-${html(s.state)}${active?' active':''} ${item.fixtures?'fixture-overview':''} ${extra}" data-item="${html(item.id)}" ${unavailable(s)?'disabled':''} ${!item.fixtures&&['light','switch'].includes(type)?`aria-pressed="${active}"`:''}>${type==='media_player'?this.mediaArt(s):''}<span class="tile-top"><span class="glyph">${icon(glyph)}</span>${status?`<span class="card-status">${html(status)}</span>`:type==='cover'?'':'<span class="state-dot"></span>'}</span>${art}${fixtures}<span class="card-copy"><strong>${html(item.name)}</strong><small>${html(item.fixtures?'Tap to choose a light':detailOverride ?? detail)}</small></span></button>`;
  },
  actionCard(action,glyph,title,detail,extra='',active=false){return `<button class="tile action-${action} ${extra} ${active?'active':''}" data-action="${action}"><span class="tile-top"><span class="glyph">${icon(glyph)}</span><span class="state-dot"></span></span><span class="card-copy"><strong>${html(title)}</strong><small>${html(detail)}</small></span></button>`;},
  roomContent(room){
    const items=this.items(room),lights=this.lightingGroup(room),audio=items.find(i=>i.role==='audio' || i.id===room.audio),video=items.find(i=>i.role==='video' || i.id===room.video);
    if(room.layout==='garage')return `<div class="grid garage-grid">${this.actionCard('morning-radio','music','Morning Radio','BBC Radio 1Xtra · Garage · 35%','featured morning',this.state(room.audio)?.state==='playing')}${room.featured_switch&&items.find(i=>i.id===room.featured_switch)?this.card(items.find(i=>i.id===room.featured_switch),'featured dartboard-tile'):this.actionCard('room-off','power',`${room.name} Off`,'AV, aircon & all lights','featured off-action')}${this.card(lights)}${items.filter(i=>i.type==='climate').slice(0,1).map(i=>this.card(i)).join('')}${items.filter(i=>i.type==='cover').slice(0,1).map(i=>this.card(i)).join('')}${video?this.card(video):''}</div>`;
    if(room.layout==='garden'){
      const s=audio&&this.itemState(audio),a=s?.attributes || {},playing=playbackVisible(s);
      const music=audio?`<button class="tile garden-music ${playing?'active':''}" data-item="${html(audio.id)}">${this.mediaArt(s)}<span class="tile-top"><span class="glyph">${icon('music')}</span></span><span class="card-copy"><strong>${html(playing?(a.media_title || a.source || 'Music playing'):'Garden Radio')}</strong>${playing&&Number.isFinite(a.volume_level)?`<small>${Math.round(a.volume_level*100)}% volume</small>`:''}</span></button>`:'';
      const lightTiles=items.filter(item=>item.type==='light').map(item=>this.card(item,'garden-light')).join('');
      return `<div class="grid garden-grid">${lightTiles}${music}${this.actionCard('room-off','power',`${room.name} Off`,'Music, lights & fountain','off-action')}${items.filter(i=>i.type==='switch' || i.type==='cover').map(i=>this.card(i)).join('')}${audio?this.actionCard('favourites','star','Station Favourites','Pick your next station','station-tile'):''}</div>`;
    }
    if(room.layout==='hall')return `<div class="hall-grid">${(room.cameras || []).map(id=>this.cameraTile(id)).join('')}<div class="hall-controls" data-hall-room="${html(room.id)}">${this.hallControls(room)}</div></div>`;
    if(items.length===1 && audio && !video || items.length===1 && items[0].type==='media_player' && items[0].role!=='video')return `<section class="room-audio-card">${this.audioListen(items[0],this.itemState(items[0]),true)}</section>`;
    return `<div class="grid room-control-grid">${items.map(i=>this.card(i)).join('')}</div>`;
  },
  hallControls(room){return this.items(room).filter(item=>item.type!=='camera').map(item=>this.card(item)).join('');},
  refreshHallControls(){
    if(this.screen || this.modal || this.bellCamera || this.idle || this.error)return false;
    const room=this.rooms.find(r=>r.id===this.roomId && r.layout==='hall');
    const controls=this.shadowRoot.querySelector('.hall-controls');
    if(!room || controls?.dataset.hallRoom!==room.id)return false;
    // Keep the camera elements attached while readings and controls update.
    controls.innerHTML=this.hallControls(room);
    this.shadowRoot.querySelector('.design-readings').innerHTML=this.readings(room);
    this.shadowRoot.querySelector('.zone-players').innerHTML=this.playbackBar(room);
    return true;
  },
  cameraTile(id){
    const view=this.screen==='cctv' && this.prefs.camera_grid_mode==='snapshots'?'auto':'live';
    return `<section class="camera-tile"><div class="camera-slot" data-camera="${html(id)}" data-camera-view="${view}" data-camera-preview></div><button class="camera-caption" data-camera-open="${html(id)}"><strong>${html(this.config.entity_names?.[id] || label(this.state(id) || {entity_id:id,attributes:{}}))}</strong></button></section>`;
  },
  clockHtml(){
    const markers=Array.from({length:60},(_,i)=>`<line x1="100" y1="7" x2="100" y2="${i%5===0?15:10}" class="${i%5===0?'hour-mark':'minute-mark'}" transform="rotate(${i*6} 100 100)"/>`).join('');
    return `<button class="idle-clock" data-action="clock-wake" aria-label="Resume wall panel"><svg viewBox="0 0 200 200" aria-hidden="true">${markers}<g class="clock-numbers"><text x="100" y="27">12</text><text x="173" y="100">3</text><text x="100" y="173">6</text><text x="27" y="100">9</text></g><line data-clock-hand x1="100" y1="106" x2="100" y2="59" class="clock-hour"/><line data-clock-hand x1="100" y1="108" x2="100" y2="35" class="clock-minute"/><line data-clock-hand x1="100" y1="114" x2="100" y2="25" class="clock-second"/><circle cx="100" cy="100" r="3" class="clock-pin"/></svg><time></time></button>`;
  },
  doorbellActionsHtml(){
    const lock=this.state(this.config.doorbell_lock);
    const status=lock?({locked:'Locked',unlocked:'Unlocked',unlocking:'Unlocking…',locking:'Locking…'})[lock.state] || 'Lock unavailable':'';
    const message=`<span role="status" class="doorbell-status">${html(this.bellMessage || status)}</span>`;
    if(this.bellConfirm && lock?.state==='locked'){
      const code=lock.attributes.code_format?'<label>Lock code <input type="password" data-bell-code autocomplete="off" required></label>':'';
      return `${message}${code}${this.button('bell-unlock','Confirm unlock','class="pill doorbell-unlock"')}${this.button('bell-cancel-unlock','Cancel','class="pill"')}`;
    }
    return message;
  },
  doorbellUnlockHtml(){
    const id=this.config.doorbell_lock;
    if(!id?.startsWith('lock.'))return '';
    const canUnlock=this.state(id)?.state==='locked' && !this.bellConfirm && !this.bellUnlocking;
    return this.button('bell-ask-unlock',icon('unlock')+(this.bellUnlocking?' Unlocking…':' Unlock door'),`class="pill doorbell-unlock" ${canUnlock?'':'disabled'}`);
  },
  doorbellHtml(){
    return `<div class="live-doorbell"><section class="doorbell-dialog" role="dialog" aria-modal="true" aria-label="Front door"><header><h2>Front door</h2><div class="doorbell-header-actions"><span class="doorbell-unlock-control">${this.doorbellUnlockHtml()}</span>${this.button('bell-close',icon('close'),'class="icon-button" aria-label="Close doorbell"')}</div></header><div class="camera-slot" data-camera="${html(this.bellCamera)}"></div><div class="doorbell-actions">${this.doorbellActionsHtml()}</div></section></div>`;
  },
  roomPlayback(room){
    if(!room)return null;
    const candidates=this.items(room).filter(i=>i.type==='media_player' && playbackVisible(this.itemState(i)));
    const item=candidates.find(i=>i.role==='video') || candidates[0];if(item)return {room,item,state:this.itemState(item)};
    const raw=room.controls.find(id=>id.startsWith('media_player.') && ['on','playing','paused','buffering'].includes(this.state(id)?.state));if(!raw)return null;
    const fallback=this.item(raw);return {room,item:fallback,state:this.itemState(fallback)};
  },
  poweredZones(){return this.rooms.map(r=>this.roomPlayback(r)).filter(Boolean);},
  playbackBar(room){
    const playback=this.roomPlayback(room),hasAV=room?.controls.some(id=>id.startsWith('media_player.'));
    const image=playback && this.mediaImage(playback.state);
    const artwork=playback?`<span class="playback-thumbnail" aria-hidden="true">${icon(playback.item.role==='video'?'av':'music')}${image?`<img src="${html(image)}" alt="">`:''}</span>`:'';
    const info=playback?`<div class="now-playing"><button class="summary" data-item="${html(playback.item.id)}">${artwork}<span><strong>${html(playback.state.attributes.media_title || playback.state.attributes.source || playback.item.name)}</strong><small>${html(room.name)}${playback.state.attributes.source?' · '+html(playback.state.attributes.source):''}${playback.state.state==='paused'?' · Paused':''}</small></span></button>${playback.item.role!=='video'?`<button class="icon-button" data-audio-command="play-pause" data-audio-id="${html(playback.item.id)}" aria-label="${playback.state.state==='playing'?'Pause':'Play'} ${html(room.name)}">${icon(playback.state.state==='playing'?'pause':'play')}</button>`:''}</div>`:'';
    return `${info}<div class="zone-tools">${this.button('zones',icon('zones'),`class="icon-button zones-button ${this.poweredZones().length?'zones-active':''}" aria-label="Sessions"`)}${hasAV?`<button class="icon-button room-power" data-room-power="${html(room.id)}" aria-label="${html(room.name)} Off. Hold for active zones">${icon('power')}</button>`:''}</div>`;
  },
  render(){
    if(!this.config)return;
    if(this.idle && !this.bellCamera){
      if(!this.shadowRoot.querySelector('.idle-clock'))this.shadowRoot.innerHTML=`<style>${liveStyle}</style>${this.clockHtml()}`;
      this.updateClock();
      return;
    }
    const room=this.rooms.find(r=>r.id===this.roomId || r.name===this.roomId) || this.rooms[0];
    if(room && this.loaded)this.roomId=room.id;
    const scroll=this.shadowRoot.querySelector('.content')?.scrollTop || 0;
    const shortcuts=this.prefs.shortcuts.map(id=>this.rooms.find(r=>r.id===id || r.name===id)).filter(Boolean);
    const title=this.screen==='rooms'?'Rooms':this.screen==='cctv'?'CCTV':room?.name || 'Rooms';
    const cameraIds=this.config.cameras || Object.values(this.hass?.states || {}).filter(s=>s.entity_id.startsWith('camera.')&&!unavailable(s)).map(s=>s.entity_id);
    const content=this.screen==='rooms'?`<div class="rooms">${this.rooms.map(r=>`<button class="room" data-room="${html(r.id)}"><span class="room-emblem">${icon('rooms')}</span><span class="room-copy"><strong>${html(r.name)}</strong><span class="room-summary">${this.readings(r)}</span></span>${icon('chevron')}</button>`).join('')}</div>`:this.screen==='cctv'?`<div class="camera-grid">${cameraIds.map(id=>this.cameraTile(id)).join('')}</div>`:room?this.roomContent(room):`<p class="muted">${this.loading?'Loading room devices…':'Room configuration is required.'}</p>`;
    this.shadowRoot.innerHTML=`<style>${liveStyle}</style><article ${this.bellCamera?"inert":""} class="panel workshop ${!this.screen?(room?.layout==='garden'?'garden-theme':room?.layout==='hall'?'hall-theme':room?.layout==='garage'?'garage-theme':'room-theme'):'room-theme'}"><header class="top"><div class="brand"><h1 class="room-title">${html(title)}</h1></div><nav aria-label="Dashboard">${shortcuts.map(r=>`<button class="pill room-shortcut" data-shortcut="${html(r.id)}" ${!this.screen&&r.id===this.roomId?'aria-current="page"':''}>${html(r.name)}</button>`).join('')}${this.button('rooms',icon('rooms')+' Rooms',`class="pill" ${this.screen==='rooms'?'aria-current="page"':''}`)}${this.button('cctv',icon('camera')+' CCTV',`class="pill" ${this.screen==='cctv'?'aria-current="page"':''}`)}${this.christmasTime?this.christmasShortcut():''}${this.config.guest_wifi?this.button('wifi',icon('wifi'),'class="pill guest-wifi-button" aria-label="Guest Wi-Fi"'):''}${this.button('settings','<span aria-hidden="true">⚙</span>','class="pill" aria-label="Screen settings"')}</nav></header>
    ${!this.screen&&room?`<div class="design-readings">${this.readings(room)}</div>`:''}${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}<main class="content">${content}</main><aside class="zone-players" aria-label="Now playing">${this.playbackBar(this.screen?null:room)}</aside><footer class="footer"><span role="status">${html(this.message || '')}</span></footer>${this.modal?this.modalHtml():''}</article>${this.bellCamera?this.doorbellHtml():''}`;
    this.shadowRoot.querySelector('.content').scrollTop=scroll;this.mountCameras();this.mountHeating();
  },
  christmasShortcut(){
    return this.button('christmas',icon('star')+' Christmas','class="pill christmas-shortcut" aria-haspopup="dialog"');
  },
  christmasCard(devices){
    const treeBulbs=[[49,26],[43,37],[55,40],[37,49],[52,51],[61,53],[31,62],[43,64],[56,65],[67,65],[24,76],[36,78],[49,75],[60,80],[73,77]];
    const houseBulbs=[[15,47],[24,40],[33,33],[42,26],[50,19],[58,26],[67,33],[76,40],[85,47]];
    const garageBulbs=[13,22,31,40,50,60,69,78,87].map(x=>[x,56]);
    return `<div class="christmas-trees ${devices.length>2?'christmas-four':''}">${devices.map(({key,tree,enabled,on,name,text})=>{
      const bulbs=tree?treeBulbs:key==='house'?houseBulbs:garageBulbs;
      const artwork=tree?'<span class="christmas-star"></span><span class="christmas-trunk"></span><span class="christmas-branches"></span>'
        :'<span class="christmas-facade"><i class="christmas-window"></i><i class="christmas-door"></i></span><span class="christmas-roof"></span><span class="christmas-snow"></span>';
      return `<button class="christmas-tree ${key}" data-christmas-device="${key}" aria-label="${html(name)}" aria-pressed="${on}" ${enabled?'':'disabled'}>
        <span class="christmas-illustration" aria-hidden="true">${artwork}
          ${bulbs.map(([x,y],i)=>`<i class="christmas-bulb" style="--x:${x}%;--y:${y}%;--bulb-size:${tree&&i%3===0?6:4}px"></i>`).join('')}
        </span>
        <strong>${html(name)}</strong><small role="status">${html(text)}</small>
      </button>`;
    }).join('')}</div>`;
  },
  modalHtml(){
    const m=this.modal;let title='',body='',extra='',actions='';
    if(m.kind==='fixtures'){title=m.item.name;extra='lighting-sheet';body=`<div class="fixture-grid">${m.item.entities.map(id=>{const i=this.item(id),s=this.state(id);if(!i || !s)return '';return `<button class="fixture-tile icon-light-card ${s.state==='on'?'active':''}" data-item="${html(id)}" aria-label="${html(i.name)}: ${html(s.state)}" aria-pressed="${s.state==='on'}" ${unavailable(s)?'disabled':''}>${controlArtwork({type:'light'},s)}<span class="light-name">${html(this.lightName(i.name))}</span></button>`;}).join('')}</div>`;}
    else if(m.kind==='zones'){title='Sessions';const zones=this.poweredZones();body=`<div class="powered-zones">${zones.map(({room,item,state})=>`<div class="powered-zone"><button class="zone-summary" data-zone-room="${html(room.id)}">${this.mediaImage(state)?`<img class="session-art" src="${html(this.mediaImage(state))}" alt="">`:`<span class="session-art session-fallback">${icon(item.role==='video'?'av':'music')}</span>`}<span><strong>${html(room.name)}</strong><small>${html(state.attributes.media_title || state.attributes.source || item.name)}</small>${state.attributes.media_artist?`<small>${html(state.attributes.media_artist)}</small>`:''}</span><span class="zone-volume">${Number.isFinite(state.attributes.volume_level)?Math.round(state.attributes.volume_level*100)+'%':''}</span></button><button class="icon-button" data-zone-off="${html(room.id)}" aria-label="${html(room.name)} Off">${icon('power')}</button></div>`).join('') || '<p class="muted">All zones are off.</p>'}</div>`;}
    else if(m.kind==='entity'){const item=this.item(m.id);if(!item)return '';title=item.name;body=this.controlsHtml(item,this.itemState(item));extra=item.type==='light'?'lighting-sheet single-control-sheet':item.type==='climate'?'climate-sheet':item.type==='media_player'?'audio-sheet':'';}
    else if(m.kind==='camera'){title=label(this.state(m.id));body=`<div class="camera-expanded"><div class="camera-slot" data-camera="${html(m.id)}"></div></div>`;extra='camera-sheet';}
    else if(m.kind==='settings'){title='Screen settings';body=`<div class="settings-fields">${this.christmasSettings()}${this.settingsHtml()}</div>`;}
    else if(m.kind==='christmas'){
      const devices=this.christmasDevices();
      title='Christmas';extra=`christmas-sheet ${devices.length>2?'christmas-wide':''}`;body=this.christmasCard(devices);
      actions=this.button('christmas-off',icon('power')+' All Off',`class="pill christmas-off" ${this.christmasPoweringOff || !devices.some(device=>device.on)?'disabled':''}`);
    }
    else if(m.kind==='wifi'){const w=this.config.guest_wifi;title='Guest Wi-Fi';const qr=qrcode(0,'M');qr.addData(`WIFI:T:${w.security || 'nopass'};S:${escapedWifi(w.ssid)};${w.password?`P:${escapedWifi(w.password)};`:''};`);qr.make();body=`<div class="guest-wifi"><div class="wifi-qr">${qr.createSvgTag({scalable:true,margin:4})}</div><div class="wifi-details"><p class="wifi-network">${html(w.ssid)}</p><p>Scan to join the guest network.</p>${w.portal_password?`<div class="portal-password"><span>Portal password</span><strong>${html(w.portal_password)}</strong></div><p class="wifi-instructions">After joining, open the Wi-Fi sign-in page and enter this password.</p>`:''}</div></div>`;}
    return `<div class="layer"><section class="sheet ${extra}" role="dialog" aria-modal="true" aria-label="${html(title)}"><header><h2>${html(title)}</h2>${actions}${this.button('close',icon('close'),'class="icon-button" aria-label="Close controls"')}</header>${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}${body}</section></div>`;
  },
  controlsHtml(item,s){
    const a=s.attributes || {};
    if(item.type==='light'){
      const modes=a.supported_color_modes || [],rgb=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m)),hsv=colourHSV(a.rgb_color),level=Math.round((a.brightness ?? 255)/2.55),on=s.state==='on',colour=`rgb(${(a.rgb_color || [255,208,145]).map(n=>Number(n)||0).join(',')})`;
      return `<div class="light-studio single-light"><section class="light-controls" style="--light-colour:${colour}"><div class="light-ident"><div class="light-orb ${on?'lit':''}">${icon('light')}</div><h3>${html(item.name)}</h3>${this.button('toggle',icon('power')+(on?'On':'Off'),`class="pill light-power" aria-pressed="${on}"`)}</div><div class="brightness-area"><label class="range-label">Brightness<output>${on?level:0}%</output><input aria-label="Brightness" type="range" min="0" max="100" value="${on?level:0}" data-control="brightness" style="--level:${on?level:0}%"></label></div><div class="colour-area">${rgb?`<div class="colour-heading"><span>Colour</span><small>Custom colour</small></div><div class="colour-pad" tabindex="0" role="button" aria-label="Colour field. Drag to choose saturation and shade" data-colour-pad style="--hue:${hsv.h};--sat:${hsv.s*100}%;--val:${(1-hsv.v)*100}%"><span class="colour-cursor"></span></div><label class="range-label hue-label">Hue<output>${Math.round(hsv.h)}°</output><input aria-label="Colour spectrum" class="hue-slider" type="range" min="0" max="359" value="${Math.round(hsv.h)}" data-control="hue"></label><div class="swatches">${['#ffd091','#e0efff','#ff973a','#ff5e9e','#a170ff','#4c9cff','#56e5be'].map((c,i)=>`<button class="swatch" data-colour="${c}" style="--swatch:${c}" aria-label="${['Warm white','Daylight','Amber','Rose','Violet','Ocean','Mint'][i]}"></button>`).join('')}</div>`:''}${modes.some(m=>['color_temp','rgbw','rgbww','white'].includes(m))?`<div class="white-presets">${[['Warm white',2700,'#ffcd91'],['Soft white',3000,'#ffe9c9'],['Pure white',4000,'#ffffff'],['Daylight',6500,'#daecff']].map(([name,k,c])=>`<button class="white-preset" data-white="${k}" style="--white:${c}"><i></i>${name}</button>`).join('')}</div>`:''}</div></section></div>`;
    }
    if(item.type==='climate'){
      const target=a.temperature ?? a.target_temp_low,min=a.min_temp ?? 5,max=a.max_temp ?? 35;
      const zones=item.heating_zones?`<div class="climate-zones" role="group" aria-label="Heating zone">${item.heating_zones.map(id=>`<button class="pill" data-climate-zone="${html(id)}" aria-pressed="${item.entities.includes(id)}">${html(this.config.climate_zone_names?.[id] || this.config.entity_names?.[id] || id)}</button>`).join('')}</div>`:'';
      if(this.config.heating_cards?.[item.entities[0]])return `${zones}<div class="heating-mount" data-heating-card="${html(item.entities[0])}"></div>`;
      return `${zones}<div class="simple-climate mode-${html(s.state)}"><div class="climate-selects"><label>Mode${this.select('hvac',(a.hvac_modes || []).map(m=>[m,({off:'Off',heat:'Heat',cool:'Cool',auto:'Auto',heat_cool:'Auto',dry:'Dry',fan_only:'Fan only'})[m] || m]),s.state)}</label>${a.fan_modes?.length?`<label>Fan${this.select('fan',a.fan_modes,a.fan_mode)}</label>`:''}</div><div class="temperature-dial" tabindex="0" role="slider" aria-label="Target temperature" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${target}" data-temperature-dial style="--angle:${-135+((target ?? min)-min)/(max-min)*270}deg"><div class="dial-knob"><span>Set temperature</span><strong><span data-dial-value>${Number.isFinite(target)?target.toFixed(1):'—'}</span><small>°</small></strong><span>Current ${html(a.current_temperature ?? '—')}°</span></div><i class="dial-pointer"></i></div><div class="temperature-stepper">${this.button('temp-down','−','class="pill" aria-label="Lower target"')}<span>Drag dial to adjust</span>${this.button('temp-up','+','class="pill" aria-label="Raise target"')}</div>${this.button('climate-power',icon('power')+(s.state==='off'?' Turn on':' Turn off'),'class="pill climate-power"')}<p class="muted">${html(s.state==='off'?'Off':s.state)+' · Target '+html(target ?? '—')}°</p></div>`;
    }
    if(item.type==='cover'){
      const selected=this.modal.cover || 'all',ids=selected==='all'?item.entities:[selected];
      return `<div class="blinds-studio">${item.entities.length>1?`<div class="blind-select">${[['all','All'],...item.entities.map(id=>[id,label(this.state(id))])].map(([id,name])=>`<button class="pill" data-cover-select="${html(id)}" aria-pressed="${id===selected}">${html(name)}</button>`).join('')}</div>`:''}<div class="blind-windows">${ids.map(id=>{const s=this.state(id),p=s?.attributes.current_position ?? (s?.state==='closed'?0:100);return `<div class="blind-window"><div class="blind-preview" style="--closed:${100-p}%"><div class="blind-fabric"></div></div><small>${html(label(s))} · ${html(coverStatus(s?.state,p))}</small></div>`;}).join('')}</div><div class="blind-commands">${this.button('cover-open','↑ Open','class="pill"')}${this.button('cover-stop','■ Stop','class="pill"')}${this.button('cover-close','↓ Close','class="pill"')}</div>${(a.supported_features&4)?`<label class="range-label">Position<output>${a.current_position ?? '—'}%</output><input aria-label="Blind position" type="range" min="0" max="100" value="${a.current_position || 0}" data-control="position" style="--level:${a.current_position || 0}%"></label><div class="blind-presets">${[0,25,50,75,100].map(p=>`<button class="pill" data-position="${p}">${p}%</button>`).join('')}</div>`:''}</div>`;
    }
    if(item.type==='media_player'){
      const room=this.rooms.find(r=>r.controls.includes(item.entities[0]));
      if(item.role==='video')return `<div class="radio-deck"><div class="radio-art" style="--station-colour:#a4c9e0">${icon('av')}</div><div><p class="eyebrow">${html(item.name)} · WATCH</p><h3>${html(s.state==='playing'?(a.source || 'Now playing'):'What are we watching?')}</h3><p class="muted">${html(s.state==='playing'?(a.media_title || ''):'Choose a source to get started')}</p></div></div><div class="watch-sources">${(a.source_list || []).map(source=>`<button class="station-choice source-card" data-source="${html(source)}" aria-pressed="${source===a.source}">${sourceArtwork(room.watch_labels?.[source] || source)}<strong>${html(room.watch_labels?.[source] || source)}</strong></button>`).join('')}</div><div class="controls">${this.button('media-off','Turn AV off','class="pill"')}${room.audio?`<button class="pill" data-audio-open="audio:${html(room.id)}">${icon('music')} Listen to radio</button>`:''}</div>`;
      const actual=this.entity(item.id),family=this.registry.entities.find(e=>e.entity_id===actual)?.platform,members=[...new Set([actual,...(a.group_members || [])])],grouping=Boolean(a.supported_features&524288);
      const zones=this.rooms.flatMap(r=>r.controls.filter(id=>id.startsWith('media_player.')).map(id=>({id,room:r.name}))).filter((z,i,all)=>all.findIndex(o=>o.id===z.id)===i && this.registry.entities.find(e=>e.entity_id===z.id)?.platform===family && Boolean(this.state(z.id)?.attributes.supported_features&524288));
      return `<div class="audio-studio"><section class="audio-listen">${this.audioListen(item,s)}</section>${grouping?`<section class="audio-group"><header class="audio-group-heading"><h3>Play in rooms</h3><span>${/sonos|music_assistant/.test(family)?'Sonos':'Control4 audio'}</span></header><div class="audio-room-list">${zones.map(z=>{const p=this.state(z.id),selected=members.includes(z.id),v=Math.round((p?.attributes.volume_level || 0)*100);return `<div class="audio-room ${selected?'joined':''}"><label class="audio-room-select"><input type="checkbox" data-member="${html(z.id)}" ${selected?'checked':''} ${z.id===actual || unavailable(p)?'disabled':''}><span><strong>${html(z.room)}</strong><small>${z.id===actual?'This room':selected?'Linked':'Add to this music'}</small></span></label>${selected?`<label class="range-label room-volume"><span>Volume</span><output>${v}%</output><input type="range" min="0" max="100" value="${v}" data-volume="${html(z.id)}" aria-label="${html(z.room)} volume" style="--level:${v}%"></label>`:''}</div>`;}).join('')}</div></section>`:''}</div>`;
    }
    return this.baseControlsHtml(item,s);
  },
  audioListen(item,s,inline=false){
    const a=s.attributes || {},library=this.modal?.id===item.id?(this.modal.browse || this.favouritesFor(item.id)):this.favouritesFor(item.id),v=Math.round((a.volume_level || 0)*100);
    const search=this.searchPlayer(item.id)?inline?`<button class="pill music-search" data-audio-open="${html(item.id)}">Search music</button>`:`<div class="music-search"><label class="range-label">Search music<input data-search value="${html(this.modal?.query || '')}" placeholder="Artist, album or track"></label>${this.button('search',this.modal?.searching?'Searching…':'Search',`class="pill" ${this.modal?.searching?'disabled':''}`)}</div>`:'';
    const choices=library.map((b,i)=>{const name=b.title || b.name,badge=/1xtra/i.test(name)?['1X','#e7ff77']:/kiss.*fresh/i.test(name)?['KISS','#ff78c5']:/kisstory/i.test(name)?['K','#ac9cff']:/r&b/i.test(name)?['R&B','#77dbc8']:['♪','#d5e89d'];return `<button class="station-choice" ${inline?`data-inline-favourite="${i}" data-audio-id="${html(item.id)}"`:`data-browse="${i}"`}><span class="station-logo" style="--station-colour:${badge[1]}">${badge[0]}</span><span><strong>${html(name)}</strong><small>${html(b.artists?.map(a=>a.name).join(', ') || b.subtitle || b.media_type || '')}</small></span>${icon(b.can_expand?'chevron':'play')}</button>`;}).join('');
    return `<div class="radio-deck"><div class="radio-art" style="--station-colour:#d5e89d">${this.mediaImage(s)?`<img src="${html(this.mediaImage(s))}" alt="">`:`<span>${/1xtra/i.test(a.media_title || '')?'1X':'♪'}</span>`}</div><div><p class="eyebrow">${html(item.name)} · LISTEN</p><h3>${html(a.media_title || a.source || 'Choose your station')}</h3><p class="muted">${html(a.media_artist || (s.state==='playing'?'Playing':s.state==='paused'?'Paused':'Choose a favourite'))}</p></div></div><div class="audio-playback"><button class="pill" data-audio-command="play-pause" data-audio-id="${html(item.id)}">${icon(s.state==='playing'?'pause':'play')}${s.state==='playing'?'Pause':'Play'}</button><button class="pill" data-audio-command="media-off" data-audio-id="${html(item.id)}">${icon('power')} Off</button>${inline?`<button class="pill" data-audio-open="${html(item.id)}">${icon('rooms')} Rooms & volumes</button>`:''}</div><label class="range-label">Volume<output>${v}%</output><input type="range" min="0" max="100" value="${v}" data-volume="${html(item.id)}" aria-label="Volume" style="--level:${v}%"></label><h4 class="favourites-title">${this.modal?.searchPlayer?'Search results':'Your favourites'}</h4>${this.modal?.searchPlayer?`<button class="pill" data-audio-browse="${html(item.id)}">${icon('star')} Favourites</button>`:''}<div class="station-list">${choices || '<p class="muted">No favourites available.</p>'}</div>${search}`;
  }
};

const liveStyle = ":host{display:block;color:#f5f2ed;font:500 16px/1.4 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;color-scheme:dark;--ink:#f5f2ed;--muted:#a8adb5;--amber:#ffc77a;--line:#343840}\r\n*{box-sizing:border-box}\r\nbutton,input,select{font:inherit}\r\nbutton,a,input,select{-webkit-tap-highlight-color:transparent}\r\nbutton,a{touch-action:manipulation}\r\nbutton{color:inherit;cursor:pointer}\r\nbutton:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--amber);outline-offset:3px}\r\nbutton:disabled{opacity:.5;cursor:default}\r\n.panel{position:relative;isolation:isolate;display:flex;flex-direction:column;min-height:540px;padding:clamp(18px,3vw,42px);background:radial-gradient(ellipse at 90% 0%,#29292c 0%,transparent 52%),#17191d;border:1px solid #30333b;border-radius:26px;overflow:hidden}\r\n:host([preview]){height:100%}\r\n:host([preview]) .panel{height:100%;min-height:0}\r\n.top{display:flex;align-items:center;justify-content:space-between;gap:12px}\r\n.brand{display:flex;align-items:center;gap:12px;font-weight:700}\r\n.brand svg{color:var(--amber)}\r\n.brand small{display:block;color:var(--muted);font-size:12px;font-weight:500}\r\nnav,.actions,.audio-actions{display:flex;align-items:center;gap:8px}\r\n.pill,.icon-button,.room,.primary{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 15px;border:1px solid var(--line);border-radius:13px;background:#23262d}\r\n.pill[aria-current=\"page\"],.primary{background:#f4eee4;color:#24211d;border-color:transparent;font-weight:700}\r\n.icon-button{min-width:46px;padding:0 10px}\r\nsvg{width:22px;height:22px;flex:none;vertical-align:middle}\r\n.heading{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:clamp(13px,3vh,28px) 0 14px}\r\nh1,h2,h3,p{margin:0}\r\nh1{font-size:clamp(30px,4vw,52px);line-height:1.05;letter-spacing:-.055em}\r\n.heading p,.muted{color:var(--muted);font-size:13px}\r\n.heading p{margin-top:6px}\r\n.count{color:var(--muted);font-size:12px;white-space:nowrap}\r\n.content{display:flex;flex-direction:column;min-height:0;flex:1;overflow:auto;padding:3px;margin:-3px}\r\n.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(94px,1fr));gap:12px;flex:1}\r\n.tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:8px;text-align:left;min-width:0;padding:clamp(10px,1.8vw,24px);border:1px solid #363a42;border-radius:19px;background:linear-gradient(145deg,#2b2e35,#22252b);text-decoration:none;color:var(--ink)}\r\n.tile:hover,.room:hover,.icon-button:hover{border-color:#78736b}\r\n.tile.active{background:linear-gradient(145deg,#463322,#2d2825);border-color:#775135}\r\n.tile-top{display:flex;align-items:center;justify-content:space-between;width:100%}\r\n.glyph{width:clamp(33px,4vw,53px);height:clamp(33px,4vw,53px);display:grid;place-items:center;border-radius:14px;background:#353943;color:#e0e3e9}\r\n.active .glyph{background:#5b4026;color:var(--amber)}\r\n.state-dot{width:8px;height:8px;border-radius:50%;background:#818792}\r\n.active .state-dot{background:var(--amber);box-shadow:0 0 13px #ffb45b80}\r\n.tile strong{display:block;font-size:clamp(15px,2vw,24px);line-height:1.15;letter-spacing:-.025em;overflow-wrap:anywhere}\r\n.tile small{color:var(--muted);display:block;margin-top:4px;font-size:12px}\r\n.tile.active small{color:var(--amber)}\r\n.footer{display:flex;justify-content:space-between;align-items:center;color:var(--muted);font-size:12px;margin-top:12px;min-height:20px;gap:8px}\r\n.footer span:first-child{display:flex;align-items:center;gap:7px}\r\n.footer i{width:7px;height:7px;border-radius:50%;background:#a4c5aa}\r\n.rooms,.sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}\r\n.room{justify-content:flex-start;text-align:left;min-height:68px;font-size:18px}\r\n.room svg:last-child{margin-left:auto}\r\n.section{border:1px solid var(--line);border-radius:18px;padding:14px;background:#22252b;min-width:0}\r\n.section h2{font-size:14px;color:var(--muted);margin-bottom:10px}\r\n.section .tile{min-height:105px;margin-top:8px}\r\n.controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}\r\n.controls .pill{min-width:46px}\r\n.now-playing{margin-top:12px;display:flex;gap:8px;align-items:center;background:#312a24;border:1px solid #795535;border-radius:16px;padding:4px 6px;box-shadow:0 8px 24px #0004}\r\n.now-playing .summary{flex:1;min-width:0;display:flex;align-items:center;gap:10px;text-align:left;color:var(--amber);background:none;border:0;min-height:46px;padding:0 8px}\r\n.summary span{min-width:0}\r\n.summary strong,.summary small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\r\n.summary small{font-size:12px;color:#e2c7aa}\r\n.layer{position:absolute;z-index:2;inset:0;display:grid;align-items:end;padding:16px;background:#0009}\r\n.sheet{width:min(100%,630px);justify-self:center;max-height:100%;overflow:auto;background:#272930;border:1px solid #53504d;border-radius:21px;padding:18px;box-shadow:0 20px 70px #0009}\r\n.sheet header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}\r\n.sheet h2{font-size:24px;letter-spacing:-.03em}\r\n.sheet input[type=range]{width:100%;accent-color:var(--amber);min-height:44px}\r\n.sheet a{color:var(--amber)}\r\n.editor{display:grid;gap:12px;padding:12px;color:var(--ink)}\r\n.editor fieldset{min-width:0;display:grid;gap:8px;border:1px solid var(--line);border-radius:15px;padding:12px}\r\n.editor legend{padding:0 5px;font-weight:750}\r\n.editor label{display:grid;gap:4px;font-size:13px;color:var(--muted)}\r\n.editor input,.editor select{min-height:44px;width:100%;padding:8px 10px;color:var(--ink);background:#1b1d22;border:1px solid #535760;border-radius:8px}\r\n.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:8px}\r\n.edit-row{background:#292c33;padding:10px;border-radius:11px;display:grid;gap:8px}\r\n.edit-row .actions{flex-wrap:wrap}\r\n.editor .pill,.editor .primary{justify-self:start}\r\n.workshop .heading{margin:16px 0 14px}\r\n.workshop h1{font-size:clamp(30px,3.8vw,46px)}\r\n.heading .eyebrow{font-size:10px;letter-spacing:.16em;color:var(--amber);margin:0 0 8px}\r\n.zone-status{border:1px solid var(--line);padding:7px 11px;border-radius:20px;color:var(--muted);font-size:12px;white-space:nowrap}\r\n.garage-grid{grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:1fr 1fr}\r\n.garage-grid .tile{grid-column:span 3}\r\n.garage-grid .featured{grid-column:span 6}\r\n.morning{background:linear-gradient(130deg,#55402a,#302a24);border-color:#8c6540}\r\n.morning .glyph{background:#715131;color:var(--amber)}\r\n.off-action{background:linear-gradient(130deg,#302b2c,#252328);border-color:#615051}\r\n.zone-players{display:flex;gap:10px;flex-wrap:wrap}\r\n.zone-players .now-playing{flex:1;min-width:230px;margin-top:10px}\r\n.light-list{display:grid;gap:8px}\r\n.light-list .pill{justify-content:space-between;text-transform:capitalize}\r\n.light-list .pill[aria-pressed=true]{border-color:var(--amber);color:var(--amber)}\r\n.workshop .sheet .controls{margin-bottom:12px}\r\n@media(max-height:650px){.workshop{padding:18px}.workshop .heading{margin:10px 0}.workshop h1{font-size:30px}.workshop .tile{padding:12px}.workshop .glyph{height:34px;width:34px}.workshop .tile strong{font-size:18px}.workshop .tile small{font-size:11px}.workshop .footer{margin-top:6px}.workshop .eyebrow{display:none}}\r\n@media(max-width:700px){.zone-status{display:none}.garage-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto}.garage-grid .tile,.garage-grid .featured{grid-column:span 1}.workshop .grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(100px,1fr))}.zone-players{gap:0}.zone-players .now-playing{min-width:0}.zone-players .summary svg{display:none}}\r\n@media(max-width:570px){.panel{padding:11px;border-radius:14px}.brand{gap:5px}.brand>svg{display:none}.pill{padding:0 8px}nav{gap:4px}.grid{gap:6px}.tile{padding:8px;border-radius:12px}.rooms,.sections{gap:7px}.count{display:none}}\r\n\r\n/* Room moods and tactile controls. */\r\n.workshop{--amber:#f6c483;--line:#454442;background:radial-gradient(ellipse at 10% 0%,#44403766,transparent 55%),#1c2020;border-color:#484b46}\r\n.workshop.garden-theme{--amber:#b9e5a2;background:radial-gradient(ellipse at 90% 0%,#37534880,transparent 60%),#172420;border-color:#3d5848}\r\n.workshop .brand>svg{background:#ffffff0c;box-sizing:content-box;padding:10px;border-radius:15px}\r\n.workshop nav{padding:5px;border:1px solid #ffffff10;border-radius:18px;background:#10171460}\r\n.workshop nav .pill{border:0;background:none;min-height:42px}\r\n.workshop nav .pill[aria-current=page]{background:#f2ecde;box-shadow:0 3px 8px #0002}\r\n.workshop .heading{margin:20px 0 17px}.workshop .heading h1{font-weight:600;letter-spacing:-.05em}\r\n.workshop .tile{isolation:isolate;overflow:hidden;transition:border-color .2s,background .2s,transform .16s,box-shadow .2s;background:#ffffff06;border-color:#ffffff16;box-shadow:inset 0 1px #ffffff05}\r\n.workshop .tile:active,.station-choice:active,.swatch:active{transform:scale(.98)}\r\n.workshop .tile:hover{border-color:#ffffff45;background-color:#ffffff0a}\r\n.workshop .tile .glyph{background:#ffffff0c;border:1px solid #ffffff0a;border-radius:50%;color:#d9dace}\r\n.workshop .tile>span:last-child{z-index:1}.workshop .tile small{line-height:1.5}\r\n.garage-grid .featured:first-child{grid-column:span 8;background:radial-gradient(circle at 70% 40%,#b08d3266,transparent 55%),linear-gradient(110deg,#504735,#393a28);border-color:#9c885f80}\r\n.garage-grid .featured:nth-child(2){grid-column:span 4}\r\n.action-morning-radio:before{content:'1X';position:absolute;right:7%;top:50%;transform:translateY(-50%) rotate(-10deg);font-weight:900;font-size:clamp(60px,9vw,126px);letter-spacing:-.12em;color:#eaff8d;opacity:.7;z-index:-1}\r\n.action-morning-radio:after{content:'';position:absolute;width:270px;height:270px;right:-35px;top:50%;transform:translateY(-50%);border:1px solid #eaff8d30;border-radius:50%;box-shadow:0 0 0 25px #eaff8d08,0 0 0 50px #eaff8d06;z-index:-1}\r\n.workshop .off-action{background:linear-gradient(135deg,#443a38,#2c2c2d);border-color:#8c736442}\r\n.off-action:after{content:'';position:absolute;right:25px;top:30px;width:60px;height:60px;border:1px solid #d3c0ac18;border-radius:50%;box-shadow:0 0 0 14px #d3c0ac08}\r\n.workshop .tile.active{background:radial-gradient(ellipse at 80% 20%,#aa825738,transparent 70%),#34372b;border-color:#d2b47675}\r\n.garden-theme .tile.active{background:radial-gradient(ellipse at 80% 20%,#84b27230,transparent 70%),#293e30;border-color:#a6d19470}\r\n.workshop .tile.active .glyph{background:#e9d7a91a;color:var(--amber)}\r\n.feature-art{pointer-events:none;position:absolute;right:20px;top:25px;opacity:.5;z-index:-1}\r\n.lamp-art{display:flex;align-items:end;gap:8px;top:35%;right:20px}\r\n.lamp-art i{height:50px;width:17px;border-radius:12px 12px 4px 4px;background:linear-gradient(#f7d78c99,#f7d78c0a);box-shadow:0 0 30px #f9cc6811}\r\n.lamp-art i:nth-child(2){height:70px;background:linear-gradient(#b9a3ff99,#b9a3ff0a)}.lamp-art i:nth-child(3){height:40px;background:linear-gradient(#9fdbba99,#9fdbba0a)}\r\n.temperature-art{position:absolute;right:22px;top:30%;color:#b9d9c280;font-size:56px;letter-spacing:-.07em;line-height:1;z-index:-1}.temperature-art small{display:inline;color:inherit;font-size:30px}\r\n.canopy-art{display:flex;gap:5px;transform:perspective(180px) rotateX(35deg) rotateZ(-12deg);top:35%;right:10%}.canopy-art i{height:55px;width:18px;background:linear-gradient(#dacb9e66,#dacb9e11);border:1px solid #dacb9e55}\r\n.blind-art{display:grid;gap:4px;top:35%;right:15%}.blind-art i{height:10px;width:55px;background:#d3c9aa66;border-radius:2px}\r\n.water-art{top:30%;right:15%;height:70px;width:70px;border-bottom:5px solid #95e2d477;border-radius:50%}\r\n.water-art i{position:absolute;width:30px;height:50px;border:2px solid #95e2d477;border-bottom:0;border-radius:50% 50% 0 0;left:20px;top:5px}.water-art i:first-child{transform:rotate(-30deg);left:5px;top:15px}.water-art i:last-child{transform:rotate(30deg);left:35px;top:15px}\r\n.type-switch.active .water-art{opacity:.9;filter:drop-shadow(0 0 9px #95e2d455)}\r\n.garden-theme .grid{grid-template-columns:repeat(4,minmax(0,1fr))}.garden-theme .garden-music{grid-column:span 2;background:radial-gradient(ellipse at 85% 50%,#93ae3e40,transparent 65%),linear-gradient(135deg,#354936,#2e3c2e)}\r\n.garden-theme .grid>.action-garden-lights{grid-column:span 1}.garden-theme .grid>.station-tile{grid-column:span 1}\r\n.garden-music{position:relative}.music-tag{display:flex;gap:7px;align-items:center;font-size:10px;letter-spacing:.12em;color:#d9e7bb}.live-tag{font-size:10px;color:#c3d8aa}\r\n.station-hero{position:absolute;right:25px;top:50%;transform:translateY(-50%) rotate(-9deg);font-size:68px;font-weight:900;color:var(--station-colour);letter-spacing:-.1em;opacity:.7;z-index:-1}\r\n.workshop .garden-music strong{max-width:75%}.station-tile .glyph{color:#d1bfff!important}.station-tile:after{content:'♪';position:absolute;font-size:85px;color:#bca1ff33;right:20px;top:15px;transform:rotate(15deg);z-index:-1}\r\n.zone-players .now-playing{background:#080e0b55;border-color:#ffffff1a;box-shadow:none}.summary strong{font-size:14px}.summary small{color:#bec4b5}\r\n.equalizer{display:flex;gap:3px;align-items:center;height:24px;padding:0 8px}.equalizer i{width:3px;height:9px;background:var(--amber);border-radius:4px;animation:equalize 1s ease-in-out infinite alternate}.equalizer i:nth-child(2){animation-delay:-.3s;height:20px}.equalizer i:nth-child(3){animation-delay:-.6s;height:14px}\r\n@keyframes equalize{to{transform:scaleY(.4)}}\r\n.layer{backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);align-items:center;background:#07100bc9}\r\n.sheet{background:radial-gradient(ellipse at 100% 0%,#46453655,transparent 65%),#252b28;border:1px solid #62695a80;padding:22px;border-radius:26px;animation:sheet-in .2s ease-out}\r\n@keyframes sheet-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}\r\n.lighting-sheet{width:min(100%,800px)}.sheet h2{font-weight:600}.sheet header{margin-bottom:16px}\r\n.light-studio{display:grid;grid-template-columns:minmax(150px,.9fr) minmax(0,1.3fr);gap:22px}\r\n.light-picker{display:flex;flex-direction:column;gap:6px}.light-picker>p{font-size:10px;padding:6px}\r\n.light-choice{display:flex;align-items:center;gap:10px;min-height:53px;padding:8px 10px;text-align:left;background:#ffffff03;border:1px solid transparent;border-radius:13px;color:#c7c9bf}\r\n.light-choice span{flex:1}.light-choice strong{display:block;font-size:13px;font-weight:600}.light-choice small{display:block;color:#9ba392;font-size:11px;margin-top:3px}.light-choice>svg:last-child{width:15px}\r\n.light-choice[aria-current=true]{background:#d9e7b812;border-color:#c7d6aa40;color:#f1f4de}\r\n.light-controls{position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;border-radius:20px;background:#00000015;padding:15px 20px}\r\n.light-controls h3{font-size:18px;font-weight:600}.light-orb{display:grid;place-items:center;width:65px;height:65px;border-radius:50%;background:#ffffff08;color:#7d887a;transition:.2s}\r\n.light-orb.lit{color:var(--light-colour);background:color-mix(in srgb,var(--light-colour) 15%,transparent);box-shadow:0 0 45px color-mix(in srgb,var(--light-colour) 30%,transparent)}.light-orb svg{width:34px;height:34px}\r\n.light-power{min-height:44px}.light-power[aria-pressed=true]{background:#d1dfb424;color:#dceebd;border-color:#b9ce9750}\r\n.range-label{display:grid;grid-template-columns:1fr auto;gap:5px;width:100%;font-size:12px;color:#c9ccbe;margin-top:8px}.range-label output{font-variant-numeric:tabular-nums;color:#f4f0df}.range-label input{grid-column:1/-1;cursor:pointer;width:100%}\r\n.sheet input[type=range]{appearance:none;-webkit-appearance:none;background:transparent;height:44px;margin:0;touch-action:pan-y}\r\n.sheet input[type=range]::-webkit-slider-runnable-track{height:10px;border-radius:10px;background:linear-gradient(90deg,#d1e2a5 var(--level,50%),#101814 var(--level,50%))}\r\n.sheet input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;height:28px;width:28px;border-radius:50%;margin-top:-9px;background:#f7f5e6;border:4px solid #536148;box-shadow:0 2px 6px #0004}\r\n.sheet input[type=range]::-moz-range-track{height:10px;border-radius:10px;background:#101814}.sheet input[type=range]::-moz-range-progress{height:10px;background:#d1e2a5}.sheet input[type=range]::-moz-range-thumb{height:22px;width:22px;border:3px solid #536148;border-radius:50%;background:#f7f5e6}\r\n.sheet .hue-slider::-webkit-slider-runnable-track{background:linear-gradient(90deg,#ff7878,#ffe678,#b5f778,#78f7ea,#7896ff,#c678ff,#ff78a9)}\r\n.colour-heading{display:flex;justify-content:space-between;width:100%;font-size:12px;margin-top:3px}.colour-heading small{color:#9da894}.swatches{display:flex;justify-content:space-between;gap:4px;width:100%}\r\n.swatch{position:relative;min-height:44px;min-width:36px;flex:1;padding:0;background:transparent;border:0;border-radius:10px}.swatch:before{content:'';position:absolute;inset:7px 4px;border-radius:50%;background:var(--swatch);border:2px solid transparent}.swatch[aria-pressed=true]:before{border-color:#fff;box-shadow:0 0 0 3px #ffffff28}\r\n.radio-deck{display:flex;align-items:center;gap:20px;margin:4px 0 20px}.radio-art{position:relative;display:grid;place-items:center;flex:none;width:90px;height:90px;border-radius:21px;background:var(--station-colour);color:#172017;overflow:hidden;box-shadow:0 10px 25px #0003}.radio-art>span{font-size:34px;font-weight:900;letter-spacing:-.1em}.radio-art i{position:absolute;height:110px;width:110px;border:1px solid #17201712;border-radius:50%;left:30px;top:20px}.radio-art i:nth-child(3){width:140px;height:140px}.radio-art i:nth-child(4){width:170px;height:170px}.radio-deck .eyebrow{font-size:10px;letter-spacing:.15em;color:#c7d1a6;margin-bottom:5px}.radio-deck h3{font-size:22px;line-height:1.15}.radio-deck p{margin-top:5px}\r\n.favourites-title{margin:0 0 10px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#a9b09c}\r\n.station-list{display:grid;grid-template-columns:1fr 1fr;gap:8px}.station-choice{display:flex;align-items:center;gap:9px;min-height:68px;padding:9px;background:#ffffff05;border:1px solid #ffffff0e;border-radius:15px;text-align:left;color:#f5f2e8;transition:.15s}.station-choice[aria-pressed=true]{border-color:#d6e9a680;background:#c7df9d10}.station-choice>span:nth-child(2){flex:1;min-width:0}.station-choice strong{display:block;font-size:12px;line-height:1.2}.station-choice small{display:block;font-size:10px;color:#9eaa96;margin-top:5px}.station-choice>svg{width:16px}.station-logo{display:grid;place-items:center;width:42px;height:42px;flex:none;border-radius:11px;background:var(--station-colour);color:#182019;font-size:14px;font-weight:900;letter-spacing:-.07em}\r\n@media(max-height:650px){.workshop{padding:16px 20px}.workshop .brand>svg{padding:6px}.workshop .heading{margin:9px 0 12px}.workshop .heading h1{font-size:30px}.workshop .tile strong{font-size:18px}.workshop .tile small{font-size:11px}.feature-art{transform:scale(.8);transform-origin:right center}.sheet{padding:16px;max-height:100%}.light-controls{gap:8px;padding:10px 16px}.light-orb{height:45px;width:45px}.light-orb svg{width:27px;height:27px}.radio-art{width:66px;height:66px}.radio-deck{margin-bottom:12px}.sheet header{margin-bottom:10px}}\r\n@media(max-width:700px){.garage-grid .featured:first-child,.garage-grid .featured:nth-child(2){grid-column:span 1}.garden-theme .grid{grid-template-columns:repeat(2,minmax(0,1fr))}.garden-theme .garden-music{grid-column:span 1}.station-hero{font-size:40px;right:12px}.garden-music strong{max-width:100%!important}.workshop .heading h1{font-size:27px}.workshop .brand>svg{display:none}.light-studio{grid-template-columns:minmax(120px,.8fr) minmax(0,1fr);gap:10px}.light-controls{padding:12px 10px}.station-list{grid-template-columns:1fr}.radio-deck h3{font-size:18px}}\r\n@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}\r\n.garden-theme .grid>.station-tile{grid-column:span 2}\r\n.climate-sheet{width:min(100%,620px)}.climate-studio{display:flex;flex-direction:column;align-items:center;gap:12px}\r\n.thermostat{--thermal:#99a99a;display:flex;flex-direction:column;align-items:center;justify-content:center;width:180px;height:180px;border:6px solid var(--thermal);border-radius:50%;background:radial-gradient(circle,#ffffff05,#0002);box-shadow:0 0 45px color-mix(in srgb,var(--thermal) 12%,transparent),inset 0 0 40px #0003}\r\n.mode-heat .thermostat{--thermal:#efbc7c}.mode-cool .thermostat{--thermal:#8acddc}.mode-auto .thermostat{--thermal:#bcdb9c}.thermo-label{font-size:11px;color:#c0c7b4}.thermostat>strong{font-size:51px;line-height:1.2;font-weight:500;letter-spacing:-.06em}.thermostat small{font-size:25px;color:#aebba6}.thermo-current{font-size:12px;color:#abb69f}\r\n.temperature-stepper{display:flex;gap:20px;align-items:center}.temperature-stepper>span{font-size:12px;color:#bfc6b1;min-width:110px;text-align:center}.temperature-stepper .pill{font-size:24px;min-width:48px}\r\n.climate-studio .range-label{max-width:400px;margin:0}.climate-modes{display:flex;justify-content:center;gap:6px;flex-wrap:wrap;width:100%}.mode-button{display:flex;flex-direction:column;align-items:center;gap:6px;justify-content:center;border:1px solid #ffffff12;border-radius:13px;background:#ffffff04;min-width:67px;min-height:61px;padding:8px;color:#b7c1ac;font-size:11px}.mode-button[aria-pressed=true]{background:#e4d7ae18;border-color:#e4d7ae80;color:#ede1ba}\r\n.fan-controls{display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center;font-size:12px;color:#bfc6b1}.fan-controls>div,.heating-presets,.climate-zones{display:flex;gap:6px;justify-content:center}.fan-controls .pill,.heating-presets .pill{min-height:44px;font-size:12px}.fan-controls [aria-pressed=true],.heating-presets [aria-pressed=true],.climate-zones [aria-pressed=true]{background:#c6dd9a22;border-color:#c6dd9a70;color:#dce9bd}.climate-zones{margin-bottom:12px}.heating-note{font-size:11px}\r\n@media(max-height:650px){.climate-studio{gap:8px}.thermostat{width:125px;height:125px;border-width:4px}.thermostat>strong{font-size:36px}.thermo-label{font-size:10px}.thermo-current{font-size:11px}.mode-button{min-height:53px}.climate-zones{margin-bottom:8px}}\r\n@media(max-width:700px){.garden-theme .grid>.station-tile{grid-column:span 1}.mode-button{min-width:54px}.light-choice{padding:7px 5px;gap:5px}}\r\n.zone-players,.player-slot{height:68px;min-height:68px;flex:none}\r\n.zone-players{align-items:flex-start}.zone-players .now-playing{height:56px}\r\n.sheet{animation:none}\r\n.sheet input.hue-slider[type=range]::-webkit-slider-runnable-track{background:linear-gradient(90deg,#ff7878,#ffe678,#b5f778,#78f7ea,#7896ff,#c678ff,#ff78a9)}\r\n.sheet input.hue-slider[type=range]::-moz-range-track{background:linear-gradient(90deg,#ff7878,#ffe678,#b5f778,#78f7ea,#7896ff,#c678ff,#ff78a9)}\r\n.zone-players{flex-wrap:nowrap}.zone-players .now-playing{min-width:0}.zone-players .now-playing>svg{margin-left:8px;color:#b8d6dc}.watch-sources{display:grid;grid-template-columns:1fr 1fr;gap:8px}.watch-sources .station-choice{min-height:54px}.watch-sources strong{flex:1;font-size:13px}.radio-art>svg{width:42px;height:42px}\r\n\r\n/* Fixed light workspace, quiet climate dial and blind position control. */\r\n.lighting-sheet{height:min(490px,100%);display:flex;flex-direction:column;overflow:hidden}\r\n.lighting-sheet>header{flex:none}.light-studio{flex:1;min-height:0;align-items:stretch}\r\n.light-picker{overflow:auto}.light-controls{min-height:0;align-items:stretch;padding:12px 16px;gap:8px;overflow:auto}\r\n.light-ident{height:54px;min-height:54px;display:flex;align-items:center;gap:10px}.light-ident h3{flex:1;font-size:15px}.light-ident .light-orb{width:40px;height:40px;flex:none}.light-ident .light-orb svg{width:24px;height:24px}.light-power{padding:0 10px;font-size:12px}\r\n.brightness-area{height:68px;min-height:68px;display:flex;align-items:center}.brightness-area .range-label{margin:0}.colour-area{flex:1;min-height:208px;display:flex;flex-direction:column;gap:3px}.colour-heading{margin:0}.colour-pad{position:relative;flex:1;min-height:88px;border-radius:12px;touch-action:none;cursor:crosshair;background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(var(--hue) 100% 50%));border:1px solid #ffffff20;outline-offset:3px}\r\n.colour-cursor{position:absolute;left:clamp(8px,var(--sat),calc(100% - 8px));top:clamp(8px,var(--val),calc(100% - 8px));transform:translate(-50%,-50%);height:17px;width:17px;border:2px solid white;border-radius:50%;box-shadow:0 1px 5px #0008;pointer-events:none}.hue-label{margin:0!important;gap:0}.hue-label input{height:32px!important;min-height:32px!important}.swatches{min-height:40px}.swatch{min-height:40px}.swatch:before{inset:5px}\r\n.no-colour{height:100%;min-height:208px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#aebba6;text-align:center;background:#0000000a;border:1px dashed #ffffff12;border-radius:12px}.no-colour small{font-size:11px;color:#879481}\r\n.climate-sheet{width:min(100%,480px)}.simple-climate{display:flex;flex-direction:column;align-items:center;gap:12px}.climate-selects{display:flex;justify-content:center;gap:12px;width:100%}.climate-selects label{display:grid;gap:4px;font-size:11px;color:#aebba6;flex:1}.climate-selects select{min-height:44px;width:100%;padding:0 10px;border:1px solid #ffffff25;background:#1c241f;color:#f0f0df;border-radius:11px;font:inherit;font-size:14px}\r\n.temperature-dial{position:relative;width:210px;height:210px;border-radius:50%;padding:18px;background:repeating-conic-gradient(from 225deg,#ffffff35 0 1deg,transparent 1deg 6deg);touch-action:none;cursor:grab;outline-offset:4px;flex:none}.temperature-dial:active{cursor:grabbing}.temperature-dial:before{content:'';position:absolute;inset:10px;background:linear-gradient(145deg,#7c8171,#3c473d);border-radius:50%;box-shadow:0 8px 20px #0005,inset 1px 1px 1px #ffffff35}.dial-knob{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;width:100%;height:100%;border:1px solid #9ca58f60;border-radius:50%;background:radial-gradient(circle at 35% 25%,#414d3e,#222b24);box-shadow:inset 0 0 0 5px #ffffff03}.dial-knob>span{font-size:11px;color:#b1bda6}.dial-knob strong{font-size:47px;font-weight:500;line-height:1.1;letter-spacing:-.05em}.dial-knob small{font-size:24px;color:#bdc8b2}.dial-pointer{position:absolute;inset:0;transform:rotate(var(--angle));pointer-events:none}.dial-pointer:before{content:'';position:absolute;top:8px;left:calc(50% - 3px);width:6px;height:15px;border-radius:5px;background:#dceeb7;box-shadow:0 0 12px #c6e99c55}.simple-climate>p{font-size:11px}.comfort-options{font-size:12px;color:#aebba6;text-align:center}.comfort-options summary{cursor:pointer;min-height:30px}.comfort-options .heating-presets{margin-top:7px}\r\n.blinds-studio{display:flex;flex-direction:column;align-items:center;gap:14px}.blind-select{display:flex;gap:6px}.blind-select [aria-pressed=true]{background:#c6dd9a22;border-color:#c6dd9a70}.blind-windows{height:160px;display:flex;justify-content:center;gap:20px}.blind-window{width:115px;text-align:center}.blind-window small{display:block;margin-top:8px;font-size:11px;color:#b5c3a9}.blind-preview{position:relative;overflow:hidden;height:130px;border:5px solid #657361;border-top-width:9px;border-radius:5px;background:linear-gradient(#6f9eaf,#aec8b1 65%,#608566);box-shadow:inset 0 0 16px #0005}.blind-preview:before{content:'';position:absolute;top:0;bottom:0;left:48%;width:3px;background:#59695455}.blind-fabric{position:absolute;top:0;left:0;right:0;height:var(--closed);background:repeating-linear-gradient(#b6baa5 0 7px,#858e79 7px 9px);border-bottom:3px solid #d1d4bc;transition:height .2s}.blind-commands{display:flex;gap:8px}.blind-commands .pill{min-width:90px}.blinds-studio>.range-label{max-width:350px;margin:0}.blind-presets{display:flex;gap:6px}.blind-presets .pill{min-height:44px;padding:0 11px;font-size:12px}.blinds-studio>p{font-size:11px;text-align:center;min-height:16px}\r\n@media(max-height:650px){.lighting-sheet{height:min(480px,100%)}.temperature-dial{height:190px;width:190px}.simple-climate{gap:9px}.blinds-studio{gap:10px}.blind-windows{height:145px}.blind-preview{height:115px}}\r\n.room-selector{display:flex;gap:8px;align-items:center;margin-left:auto;font-size:11px;color:#aebba6}.room-selector select{max-width:200px;min-height:44px;padding:0 10px;border:1px solid #ffffff25;border-radius:12px;color:#f0f0df;background:#232b26;font-size:13px}.top{flex-wrap:wrap}.top nav{margin-left:0}\r\n.room-control-grid{grid-template-rows:none;grid-auto-rows:minmax(140px,1fr)}.room-control-grid .tile{min-height:140px}.empty-room{margin:auto;max-width:400px;text-align:center;line-height:1.8}\r\n.room-control-grid{flex:0;grid-auto-rows:170px}.room-control-grid .tile{min-height:170px}.room-audio-card{width:min(100%,760px);padding:20px 24px;border:1px solid #ffffff19;border-radius:22px;background:radial-gradient(ellipse at 100% 0%,#8ba55818,transparent 70%),#ffffff04}.room-audio-card>.range-label{margin-top:12px}.room-audio-card input[type=range]{width:100%;min-height:44px;accent-color:#d1e2a5}.room-audio-card .controls{margin:12px 0 0}.room-audio-card .radio-deck{margin-bottom:14px}.room-audio-card .station-choice{min-height:62px}\r\n.light-studio.single-light{grid-template-columns:minmax(0,1fr)}.single-light>.light-picker{display:none}.lighting-sheet:has(.single-light){width:min(100%,480px)}\r\n.room-audio-card{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.3fr);column-gap:24px;row-gap:8px;align-items:start;width:min(100%,1000px)}.room-audio-card .radio-deck{grid-column:1;grid-row:1;margin:0}.room-audio-card .favourites-title{grid-column:2;grid-row:1;margin:0;align-self:end}.room-audio-card .station-list{grid-column:2;grid-row:2/span 2}.room-audio-card .controls{grid-column:1;grid-row:2;margin:0}.room-audio-card>.range-label{grid-column:1;grid-row:3;margin:0}.room-audio-card .radio-deck h3{font-size:20px}\r\n@media(max-width:700px){.room-audio-card{display:block}.room-audio-card .radio-deck{margin-bottom:12px}.room-audio-card .favourites-title{margin-bottom:8px}.room-audio-card .controls{margin-top:10px}.room-audio-card>.range-label{margin-top:10px}}\r\n@media(max-height:650px){.room-audio-card{padding:12px 16px}.room-audio-card .radio-deck{margin-bottom:10px}.room-audio-card .station-list{gap:6px}.room-audio-card .station-choice{min-height:55px}.room-audio-card .controls{margin-top:8px}.room-audio-card>.range-label{margin-top:6px}}\r\n.hall-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:1.25fr 1fr;gap:12px;flex:1;min-height:0}.hall-grid .tile{min-height:100px}.hall-theme{background:radial-gradient(ellipse at 90% 0%,#4a514b66,transparent 70%),#1b2422}\r\n.camera-tile{position:relative;isolation:isolate;grid-column:span 2;overflow:hidden;padding:0;border:1px solid #94ac9660;border-radius:18px;background:#384d43;min-height:120px;text-align:left;color:#fff;cursor:pointer}.camera-illustration{display:block;width:100%;height:100%;object-fit:cover;min-height:0}.camera-caption{position:absolute;inset:auto 0 0;padding:22px 15px 10px;background:linear-gradient(transparent,#05150cd9)}.camera-caption strong{font-size:17px;display:block}.camera-caption small{font-size:10px;color:#c2d7c2}.camera-badge{position:absolute;top:10px;right:10px;border-radius:5px;background:#172b24cc;padding:4px 6px;font-size:9px;letter-spacing:.1em}.camera-expanded{height:300px;border-radius:16px;overflow:hidden;margin-bottom:12px}.camera-expanded .camera-illustration{width:100%;height:100%}\r\n.camera-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:170px;gap:12px}.camera-grid .camera-tile{grid-column:auto}.camera-select{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;font-size:12px}.camera-select select{background:#19241d;color:#e8eddf;border:1px solid #6a7860;border-radius:10px;min-height:44px;padding:0 10px;min-width:160px}.source-artwork{width:100%;height:75px;display:block}.watch-sources{grid-template-columns:repeat(3,minmax(0,1fr))}.watch-sources .source-card{flex-direction:column;gap:3px;min-height:112px;padding:8px}.source-card strong{font-size:12px;text-align:center;flex:0}.watch-sources .source-card>svg{width:100%;height:70px}.top nav .pill[data-nav=cctv]{white-space:nowrap}.top nav .pill[data-nav=cctv] svg{width:17px;height:17px}\r\n@media(max-width:700px){.camera-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.top nav{gap:2px}.top nav .pill{padding:0 8px}.watch-sources{grid-template-columns:repeat(2,minmax(0,1fr))}}\r\n@media(max-width:700px){.room-selector{margin-left:0}.room-selector>span{display:none}.room-selector select{max-width:160px}.top{gap:7px}}\r\n.tile.type-light,.tile[data-action$=\"-lights\"]{touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}\r\n.white-presets{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:5px}.white-preset{min-height:46px;border:1px solid #ffffff20;border-radius:9px;background:#ffffff07;color:#dae3cc;font:inherit;font-size:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;flex-direction:column}.white-preset i{width:12px;height:12px;border-radius:50%;background:var(--white)}.white-preset[aria-pressed=true]{border-color:#c6dd9a;background:#c6dd9a20}.door-control{text-align:center;padding:24px}.door-symbol svg{width:65px;height:65px;color:#c6dd9a}.door-control h3{margin:20px}\r\n.lighting-sheet .light-controls{padding:8px 12px;gap:6px}.lighting-sheet .light-ident{height:44px;min-height:44px}.lighting-sheet .brightness-area{height:56px;min-height:56px}.lighting-sheet .colour-area{min-height:0}.lighting-sheet .colour-pad{min-height:65px}.lighting-sheet .swatches{min-height:34px}.lighting-sheet .swatch{min-height:34px}.lighting-sheet .white-presets{flex-shrink:0}\r\n@media(max-height:650px){.room-control-grid{grid-auto-rows:156px}.room-control-grid .tile{min-height:156px}}\r\n.tile.type-blinds,.tile.type-switch{touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}\r\n\r\n\r\n.top{flex-wrap:nowrap;min-width:0}.top .brand{flex:none}.top nav{margin-left:auto;min-width:0;max-width:78%;overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}.top nav::-webkit-scrollbar{display:none}.top nav .pill{flex:none;white-space:nowrap}.room-shortcut,.room{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}\r\n.card-status{display:inline-flex;align-items:center;min-height:24px;padding:3px 9px;border:1px solid #ffffff16;border-radius:20px;background:#ffffff05;color:#aebbb3;font-size:10px;line-height:1.2;letter-spacing:.025em}.active .card-status{color:#ead6ab;border-color:#dfc58b40;background:#e5c78c0c}.card-copy{position:relative;max-width:90%}.control-art{position:absolute;right:20px;top:38px;width:72px;height:72px;color:#a5b7ad75;z-index:-1;pointer-events:none}.control-art>svg{width:100%;height:100%;overflow:visible}.control-art .bulb-glass{fill:#c6d9ca0c}.control-art.illuminated{color:var(--bulb-colour);filter:drop-shadow(0 0 15px color-mix(in srgb,var(--bulb-colour) 40%,transparent))}.illuminated .bulb-glass{fill:color-mix(in srgb,var(--bulb-colour) 36%,transparent)}.type-light.active .glyph{box-shadow:0 0 20px #ffcf7e28;color:#ffd38f!important}.type-lock.state-locked .control-art{color:#bad2b5bd}.type-lock.state-unlocked .control-art{color:#e9c58abd}.lock-body{fill:#a6cba31a}.state-unlocked .lock-body{fill:#e9c58a20}.blind-shade,.curtain-fabric{fill:#b7c9af55}.window-glass{fill:#9fc4cf0c}.type-blinds .control-art{top:36px}.type-blinds .card-copy{max-width:78%}\r\n.rooms .room{min-height:96px;padding:14px 16px;gap:14px;background:linear-gradient(120deg,#ffffff08,#ffffff03);border-color:#ffffff18;border-radius:17px}.room-emblem{height:42px;width:42px;border:1px solid #ffffff10;border-radius:13px;display:grid;place-items:center;color:#c1d1bf;background:#b5c8a90a;flex:none}.room-copy{flex:1;min-width:0}.room-copy>strong{display:block;font-size:17px;font-weight:600;letter-spacing:-.025em}.room-summary{display:flex;flex-wrap:wrap;gap:5px 13px;margin-top:8px;font-size:10px;color:#98aaa0;line-height:1.2}.room-summary>span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}.room-summary svg{height:12px;width:12px;stroke-width:1.6}.room-summary .room-lights-on{color:#d9c693}.room>.room-copy+svg{height:16px;width:16px;color:#8b9b91}\r\n@media(max-height:650px){.control-art{width:64px;height:64px;top:40px;right:18px}.hall-grid .control-art{width:49px;height:49px;top:39px;right:16px}.workshop .card-copy strong{font-size:17px}.rooms .room{min-height:90px}.card-status{font-size:10px}}\r\n.action-garage-lights.active .glyph,.action-garden-lights.active .glyph{box-shadow:0 0 20px #ffcf7e28;color:#ffd38f!important}.tile.type-lock{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}\r\n.footer{justify-content:flex-end}.footer [role=status]{margin-left:auto}.tile.type-climate{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}\r\n.workshop .tile.type-climate.state-heat{background:radial-gradient(ellipse at 80% 25%,#e694423b,transparent 72%),#393027;border-color:#e5a35d80;--climate-accent:#f3b16b;box-shadow:inset 0 1px #ffcb8b12,0 0 24px #e68a2e0b}.workshop .tile.type-climate.state-cool{background:radial-gradient(ellipse at 80% 25%,#4da2ec38,transparent 72%),#243340;border-color:#72b9ed80;--climate-accent:#8dceff;box-shadow:inset 0 1px #b5ddff12,0 0 24px #54a8eb0b}.workshop .tile.type-climate.state-auto,.workshop .tile.type-climate.state-heat_cool{background:radial-gradient(ellipse at 80% 25%,#65c8ba30,transparent 72%),#253a37;border-color:#86cbb980;--climate-accent:#a0decb}\r\n.workshop .tile.type-climate.active .glyph{color:var(--climate-accent,#bcd3c5);background:color-mix(in srgb,var(--climate-accent,#bcd3c5) 12%,transparent);box-shadow:0 0 18px color-mix(in srgb,var(--climate-accent,#bcd3c5) 15%,transparent)}.workshop .tile.type-climate.active .card-status{color:var(--climate-accent,#bcd3c5);border-color:color-mix(in srgb,var(--climate-accent,#bcd3c5) 35%,transparent);background:transparent}.workshop .tile.type-climate.active .temperature-art{color:color-mix(in srgb,var(--climate-accent,#bcd3c5) 65%,transparent)}\r\n.simple-climate.mode-heat{--dial-accent:#f3b16b}.simple-climate.mode-cool{--dial-accent:#8dceff}.simple-climate.mode-auto{--dial-accent:#a0decb}.simple-climate .dial-pointer:before{background:var(--dial-accent,#dceeb7);box-shadow:0 0 12px var(--dial-accent,#c6e99c55)}\r\n.top{margin-bottom:18px}.top .brand .room-title{font-size:25px;line-height:1.1;letter-spacing:-.045em;font-weight:600}.top nav{max-width:77%}.guest-wifi-button{padding:0 12px!important;min-width:44px}.guest-wifi-button svg{width:20px;height:20px}.guest-wifi{display:grid;grid-template-columns:230px minmax(0,1fr);gap:28px;align-items:center;padding:12px 8px 22px}.wifi-qr{padding:0;background:#fff;border-radius:16px;overflow:hidden;line-height:0;aspect-ratio:1}.wifi-qr svg{display:block;width:100%;height:100%}.wifi-network{font-size:27px;font-weight:600;letter-spacing:-.04em;color:#edf2df!important}.wifi-details>p{color:#b8c4b3;font-size:13px;margin-bottom:10px}.portal-password{padding:16px 18px;margin:22px 0 16px;border:1px solid #aabe9b35;background:#bbd1a50b;border-radius:14px}.portal-password span{display:block;font-size:11px;color:#a2b598;margin-bottom:7px}.portal-password strong{font-size:24px;font-weight:500;letter-spacing:.02em}.wifi-instructions{line-height:1.65}.sheet:has(.guest-wifi){width:min(100%,660px)}\r\n@media(max-height:650px){.room-control-grid{grid-auto-rows:185px}.room-control-grid .tile{min-height:185px}.top{margin-bottom:16px}.top .brand .room-title{font-size:24px}}\r\n@media(max-width:600px){.top .brand .room-title{font-size:20px}.top nav{max-width:70%}.guest-wifi{grid-template-columns:1fr;gap:16px;text-align:center}.wifi-qr{width:200px;margin:auto}.portal-password{margin:12px 0}.wifi-details>p{margin-bottom:5px}}\r\n.wifi-details>.wifi-network{font-size:27px;font-weight:600;line-height:1.2}\r\n.light-choice{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}.light-choice.light-on>svg:first-child{color:#f4ce8c;filter:drop-shadow(0 0 6px #ffc96a65)}.light-choice.light-on>svg:last-child{color:#d7e7b8}.light-choice>svg:last-child{opacity:.75;width:17px;height:17px}.light-choice.light-on small{color:#d2c49c}\r\n.fixture-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:150px;gap:12px;overflow:auto;align-content:start;flex:1;min-height:0;padding:3px}.fixture-tile{position:relative;isolation:isolate;overflow:hidden;border:1px solid #ffffff1a;border-radius:17px;background:linear-gradient(145deg,#ffffff07,#ffffff03);padding:14px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}.fixture-tile.active{background:radial-gradient(ellipse at 75% 25%,#dfb65c26,transparent 80%),#34372b;border-color:#d2b47675}.fixture-state{border:1px solid #ffffff15;border-radius:15px;padding:3px 8px;font-size:10px;color:#acbba9}.fixture-tile.active .fixture-state{color:#e9d2a4;border-color:#d5c39140}.fixture-copy{position:relative;z-index:1;max-width:95%}.fixture-copy strong{display:block;font-size:15px;font-weight:600}.fixture-copy small{display:block;color:#a5b09d;font-size:11px;margin-top:5px}.fixture-tile .control-art{height:63px;width:63px;top:15px;right:18px}\r\n@media(max-width:600px){.fixture-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:140px}}\r\n.lighting-sheet:has(.fixture-grid){height:auto;max-height:480px}.fixture-grid{flex:0 1 auto;max-height:360px}.lighting-sheet:has(.single-light):not(:has(.colour-pad)){height:auto}.colour-area:empty{display:none}\r\n.audio-sheet{width:min(100%,920px);height:min(490px,100%);display:flex;flex-direction:column;overflow:hidden}.audio-sheet>header{flex:none}.audio-studio{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:24px;min-height:0;flex:1}.audio-listen{min-height:0;overflow:auto;padding-right:3px}.audio-listen .radio-deck{margin-bottom:16px}.audio-listen .radio-art{width:62px;height:62px}.audio-listen .radio-deck h3{font-size:22px}.audio-listen .station-list{gap:7px}.audio-listen .station-choice{min-height:56px;padding:8px 10px}.audio-listen .station-logo{width:34px;height:34px;font-size:12px}.audio-listen .favourites-title{margin:0 0 10px}.audio-playback{display:flex;gap:8px;margin-top:12px}.audio-group{display:flex;flex-direction:column;min-height:0;padding-left:20px;border-left:1px solid #ffffff13}.audio-group-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 10px!important;flex:none}.audio-group-heading h3{font-size:17px}.audio-group-heading>span{font-size:10px;color:#acc3a3;padding:4px 8px;border:1px solid #a4c79a30;border-radius:12px;white-space:nowrap}.audio-room-list{overflow:auto;min-height:0;display:flex;flex-direction:column;gap:8px;padding-right:3px}.audio-room{flex:none;border:1px solid #ffffff13;border-radius:13px;padding:10px 12px;background:#ffffff03}.audio-room.joined{border-color:#b7d49a40;background:#adcf9008}.audio-room-select{display:flex;align-items:center;gap:10px;min-height:34px;cursor:pointer}.audio-room-select input{width:20px;height:20px;flex:none;accent-color:#c6dd9a}.audio-room-select strong{font-size:13px;font-weight:600;display:block}.audio-room-select small{font-size:10px;color:#9dac95;display:block;margin-top:2px}.audio-room .room-volume{margin:6px 0 0;font-size:10px;gap:0}.audio-room .room-volume input{height:30px;min-height:30px}.audio-room .room-volume>span{color:#9dac95}.ungroup-audio{flex:none;align-self:flex-start;margin-top:10px;font-size:11px;min-height:36px}\r\n@media(max-width:650px){.audio-studio{grid-template-columns:1fr;overflow:auto}.audio-sheet{height:min(580px,100%)}.audio-listen,.audio-group{overflow:visible}.audio-group{padding:16px 0 0;border-left:0;border-top:1px solid #ffffff13}.audio-room-list{overflow:visible}.audio-studio .station-list{grid-template-columns:1fr 1fr}.audio-listen .station-choice strong{font-size:11px}.audio-listen .station-choice small{display:none}}\r\n\n:host{display:block;font-family:Inter,system-ui,-apple-system,sans-serif;color:#f4f1ea;--accent:#eac994;--muted:#a5aaa9;-webkit-tap-highlight-color:transparent}*{box-sizing:border-box}button,input,select{font:inherit}button{cursor:pointer;color:inherit}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:3px}button:disabled{opacity:.4;cursor:default}button svg{width:23px;height:23px;flex-shrink:0}.live-shell{height:calc(100dvh - 56px);min-height:540px;display:flex;flex-direction:column;background:radial-gradient(ellipse at 20% 0,#273735 0,transparent 65%),#121b1c;padding:0 28px;border-radius:22px;overflow:hidden}.live-header{display:flex;align-items:center;gap:20px;min-height:96px;border-bottom:1px solid #ffffff10}.live-header h1{font-size:30px;letter-spacing:-1px;margin:0;white-space:nowrap}.live-header nav{display:flex;gap:6px;flex:1;overflow:auto}.live-tools{display:flex;gap:6px}.live-header button,.live-dialog header button,.live-doorbell header button{background:transparent;border:0;border-radius:14px;padding:12px;display:flex;gap:8px;align-items:center;color:#c6cfcc}.live-header nav button.selected{background:#eac99420;color:#efd6b0}.live-tools button:last-child{font-size:25px}.live-main{overflow:auto;flex:1;padding:22px 0}.live-readings{display:flex;flex-wrap:wrap;gap:10px;color:#bac9c3;font-size:13px;margin-bottom:24px}.live-readings span+span:before{content:'·';padding-right:10px;color:#6c8279}.live-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:16px}.live-tile{min-height:205px;display:flex;flex-direction:column;align-items:flex-start;padding:22px;border:1px solid #ffffff0c;border-radius:22px;background:linear-gradient(145deg,#ffffff08,#ffffff02);text-align:left;position:relative;overflow:hidden;touch-action:pan-y;user-select:none;-webkit-user-select:none}.live-tile.active{background:linear-gradient(145deg,#75624340,#3c392a30);border-color:#eac99428}.live-tile .control-art{height:80px;width:80px;margin-bottom:20px;position:static}.live-tile strong{font-size:17px;font-weight:550;letter-spacing:-.2px}.live-detail{font-size:13px;color:#a7b6b0;margin-top:8px;text-transform:capitalize}.live-symbol{height:80px;display:flex;align-items:center;margin-bottom:20px;color:#b5c2bd}.live-symbol svg{width:43px;height:43px}.live-tile.climate.heat,.live-tile.climate.heating{background:linear-gradient(145deg,#a76c3038,#302b22)}.live-tile.climate.heat .live-symbol{color:#ffb36c}.live-tile.climate.cool{background:linear-gradient(145deg,#386c9c40,#202d36)}.live-tile.climate.cool .live-symbol{color:#89c9ff}.live-tile.climate.auto,.live-tile.climate.heat_cool{background:linear-gradient(145deg,#3c85763b,#24332e)}.live-footer{height:76px;min-height:76px;border-top:1px solid #ffffff0d;display:flex;align-items:center}.live-footer>button{display:flex;align-items:center;gap:16px;background:none;border:0;width:100%;text-align:left}.live-footer span{display:flex;flex:1;flex-direction:column;gap:3px}.live-footer small{color:var(--muted)}.live-error{padding:12px;background:#653b32;border-radius:12px;margin-bottom:18px}.live-error button{margin-left:15px}.live-scrim,.live-doorbell{position:fixed;inset:0;z-index:1000;background:#080e11bc;backdrop-filter:blur(14px);display:flex;align-items:center;justify-content:center;padding:24px}.live-dialog{width:min(520px,100%);max-height:90dvh;background:#1c292a;border:1px solid #ffffff19;border-radius:26px;box-shadow:0 25px 100px #0007;display:flex;flex-direction:column;overflow:hidden}.live-dialog.wide{width:min(1050px,100%)}.live-dialog header,.live-doorbell header{display:flex;justify-content:space-between;align-items:center;padding:18px 24px;border-bottom:1px solid #ffffff0c}.live-dialog h2,.live-doorbell h2{font-size:24px;margin:0;letter-spacing:-.5px}.live-dialog-body{overflow:auto;padding:24px}.live-dialog-body label{display:block;color:#aebfb8;font-size:14px;margin:20px 0}.live-dialog-body input:not([type=checkbox]),.live-dialog-body select{display:block;width:100%;margin-top:12px}.live-dialog-body input[type=text],.live-dialog-body input:not([type]),.live-dialog-body input[type=password],.live-dialog-body select{background:#101c1d;border:1px solid #ffffff20;padding:14px;border-radius:12px;color:#fff}.live-dialog-body button,.live-main>button{border:1px solid #ffffff16;background:#ffffff08;border-radius:13px;padding:13px 17px;display:inline-flex;gap:8px;align-items:center}.live-dialog-body input[type=range]{accent-color:#eac994;min-height:40px}.live-dialog-body output{float:right;color:#e6d1aa}.live-presets{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}.live-presets button{flex:1;justify-content:center;white-space:nowrap}.colour-picker input[type=color]{height:100px;border:0;padding:0;border-radius:18px;overflow:hidden;background:transparent}.live-swatches{display:flex;justify-content:space-between;gap:12px}.live-swatches button{height:44px;width:44px;border-radius:50%;background:var(--swatch);border:3px solid #ffffff35}.live-dial{display:flex;align-items:center;justify-content:center;gap:20px;padding:30px 0}.live-dial strong{width:180px;height:180px;border-radius:50%;border:6px solid #627e73;display:flex;align-items:center;justify-content:center;font-size:57px;font-weight:350;box-shadow:inset 0 0 30px #0005,0 0 30px #80b7a212}.live-dial.heat strong{border-color:#d99b66}.live-dial.cool strong{border-color:#6aade1}.live-dial small{font-size:25px}.live-dial button{width:46px;height:46px;justify-content:center;font-size:25px;border-radius:50%}.live-current{text-align:center;color:#a6b8b0}.live-room-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.live-room-grid button{display:block;text-align:left;min-height:120px;touch-action:pan-y;user-select:none;-webkit-user-select:none}.live-room-grid strong{font-size:20px}.live-room-grid .live-readings{margin:15px 0 0;font-size:12px}.live-hint{color:#82978e;font-size:13px;line-height:1.6}.live-camera-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px}.live-camera-grid h3{font-size:16px}.camera-slot{overflow:hidden;border-radius:16px;min-height:160px;background:#0d1516}.live-doorbell{z-index:2000;background:#080e11;backdrop-filter:none;display:flex;flex-direction:column;padding:0}.live-doorbell header{width:100%;min-height:76px}.live-doorbell .camera-slot{flex:1;width:100%;border-radius:0;display:flex;align-items:center;justify-content:center}.live-doorbell .camera-slot>*{width:100%;max-height:calc(100dvh - 76px)}.live-now{text-align:center}.live-now img{height:180px;max-width:100%;object-fit:cover;border-radius:20px}.live-now>svg{width:60px;height:60px;margin:20px}.live-now p{color:#a4b7ad}.live-group-room{padding:8px 0;border-top:1px solid #ffffff10}.live-group-room label{display:flex;gap:12px;align-items:center}.live-group-room input[type=checkbox]{accent-color:var(--accent);width:22px;height:22px}.live-library{display:grid;gap:8px;margin:16px 0}.live-wifi{text-align:center}.live-wifi>svg{width:240px;background:white;border-radius:12px;padding:10px}.portal-password{font-size:24px;letter-spacing:1px}details{color:#aebfb8;font-size:13px;line-height:1.6}@media(max-width:750px){.live-shell{padding:0 16px}.live-header{gap:10px;flex-wrap:wrap;padding:16px 0;min-height:100px}.live-header h1{font-size:25px;flex:1}.live-header nav{order:3;flex-basis:100%}.live-tools button{padding:8px}.live-tools button span{display:none}.live-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.live-tile{padding:18px;min-height:185px}.live-scrim{padding:12px}.live-dialog-body{padding:20px}.live-dial{gap:12px}.live-dial strong{height:150px;width:150px;font-size:46px}}\n.live-tile .control-art{z-index:0}.live-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.live-main>button{margin-top:20px}.room-cameras{margin-bottom:22px;grid-template-columns:repeat(2,minmax(0,1fr))}.live-doorbell .camera-slot>*{width:min(100%,calc((100dvh - 84px)*1.3333))}.live-doorbell .camera-slot{flex-shrink:1;min-height:0;background:#080e11}@media(max-width:1100px){.live-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:750px){.live-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.room-cameras{grid-template-columns:1fr}}\r\n:host{font:500 16px/1.4 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif}.panel.workshop{height:calc(100dvh - 56px);min-height:0}.design-readings{display:flex;gap:14px;flex-wrap:wrap;color:#a6b7aa;font-size:11px;margin:-2px 0 14px}.design-readings span+span:before{content:\"·\";margin-right:14px;color:#687c70}.single-control-sheet{width:min(100%,480px)}.lighting-sheet:has(.fixture-grid){height:min(510px,90dvh)}.single-control-sheet .light-controls{height:390px}.single-control-sheet .colour-area{min-height:230px}.single-control-sheet .colour-pad{min-height:105px}.sheet .camera-slot{height:100%;min-height:0}.camera-tile .camera-slot{position:absolute;inset:0;border-radius:0}.camera-tile .camera-slot>*{width:100%;height:100%}.camera-tile .camera-caption{border:0;width:100%;text-align:left;cursor:pointer}.hall-grid{grid-template-rows:minmax(150px,1.25fr) minmax(120px,1fr)}.radio-art img{width:100%;height:100%;object-fit:cover}.sheet .station-list{margin-top:12px}.audio-listen>.range-label{margin-bottom:18px}.settings-fields>label{display:block;margin:18px 0;color:#aebfb0;font-size:13px}.settings-fields input,.settings-fields select{display:block;width:100%;margin-top:7px;background:#18201c;color:#f5f2e8;border:1px solid #ffffff25;border-radius:11px;padding:12px}.settings-fields pre{font-size:11px;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto}.sheet .live-error{margin-top:12px}.zone-players>.now-playing>svg{height:24px;width:24px}.source-card strong{overflow-wrap:anywhere}.settings-fields{width:min(500px,100%)}.sheet:has(.guest-wifi){width:min(100%,660px)}.sheet:has(.settings-fields){width:min(100%,540px)}.room-audio-card .audio-playback{display:flex;flex-wrap:wrap;gap:8px}.hall-grid .tile{min-height:0}.camera-sheet{width:min(100%,960px)}.camera-sheet .camera-expanded{height:min(65dvh,600px)}@media(max-width:700px){.panel.workshop{padding:16px}.design-readings{font-size:10px;gap:10px}.design-readings span+span:before{margin-right:10px}.hall-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:170px repeat(2,140px)}.hall-grid .camera-tile{grid-column:span 1}.hall-theme .content{overflow:auto}.room-title{white-space:nowrap}.top nav{max-width:75%}}\r\n.panel.workshop{height:var(--panel-height,calc(100dvh - 56px))}.sheet .range-label select,.sheet .range-label input:not([type=range]){padding:10px;border-radius:10px;background:#18231d;color:#e7eddf;border:1px solid #ffffff25}.sheet .range-label select{grid-column:1/-1}\r\n.fixture-overview .fixture-summary{position:absolute;inset:76px 20px auto;display:grid;gap:5px;max-width:calc(100% - 40px);z-index:1}.fixture-summary-row{display:flex;align-items:center;gap:7px;font-size:11px;color:#9eafa4;min-width:0}.fixture-summary-row>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fixture-summary-row>i{height:5px;width:5px;flex:none;background:#64756a;border-radius:50%}.fixture-summary-row.on{color:#e0cfaa}.fixture-summary-row.on>i{background:#f5d798;box-shadow:0 0 9px #f5d79870}.fixture-summary-row small{font-size:10px!important;color:inherit!important;margin:0!important;white-space:nowrap}.fixture-summary-row.unavailable{opacity:.45}.fixture-overview .control-art{opacity:.32}.fixture-overview .card-copy{max-width:100%}@media(max-height:700px){.fixture-overview .fixture-summary{top:62px;gap:3px;left:14px;right:14px}.fixture-summary-row{font-size:10px}.fixture-summary-row small{font-size:9px!important}}\r\n.music-search{margin-top:18px}.music-search input{grid-column:1/-1;background:#17211b;color:#edf1e5;border:1px solid #ffffff25;border-radius:10px;padding:12px}.music-search>button{margin-top:8px}.sheet:has(.audio-studio){overflow:auto}.room-audio-card>.music-search{grid-column:2}.room-audio-card .station-list{grid-row:2/span 3}\r\n@media(max-height:700px){.fixture-overview .fixture-summary{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px;top:62px;gap:4px 12px}.fixture-summary-row{font-size:9px}.fixture-summary-row small{font-size:9px!important}.fixture-summary-row.unavailable small{font-size:0!important}.fixture-summary-row.unavailable small:after{content:\"—\";font-size:10px}}\r\n.icon-light-card{display:flex;align-items:center;justify-content:center;position:relative}.icon-light-card>.control-art{position:relative;inset:auto;width:82px;height:82px;z-index:0;opacity:1;margin:0}.fixture-bulbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;width:100%;align-content:center}.fixture-bulb{display:flex;justify-content:center}.fixture-bulb .control-art{position:relative;inset:auto;width:46px;height:46px;z-index:0;opacity:1}.fixture-bulb.unavailable{opacity:.23}.fixture-grid .icon-light-card .control-art{position:relative;inset:auto;width:75px;height:75px;opacity:1}.zone-tools{display:flex;align-items:center;gap:8px;margin-left:auto;flex:none;height:68px;padding-top:10px}.zone-tools .icon-button{height:56px;width:52px;border-color:#ffffff1a;background:#ffffff05}.zone-tools .zones-active{color:#d8dfb0;border-color:#b5c49640}.zone-players>.now-playing{margin-right:4px}.powered-zones{display:grid;gap:10px}.powered-zone{display:flex;gap:10px;align-items:center;padding:8px;border:1px solid #ffffff16;border-radius:15px;background:#ffffff04}.zone-summary{display:flex;align-items:center;gap:14px;flex:1;min-width:0;background:none;border:0;padding:8px;text-align:left}.zone-summary>svg{height:28px;width:28px;color:#b9d3bd}.zone-summary>span{min-width:0;flex:1}.zone-summary strong,.zone-summary small{display:block}.zone-summary strong{font-size:17px;font-weight:550}.zone-summary small{font-size:12px;color:#a8b9aa;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.zone-summary .zone-volume{flex:none;font-size:12px;color:#d4dcbf}.climate-zones{display:flex;gap:8px;justify-content:center;margin-bottom:16px}.climate-zones [aria-pressed=true]{background:#d6e2aa1c;border-color:#c9d69a70}@media(max-width:700px){.zone-tools{gap:5px}.zone-tools .icon-button{width:44px}.fixture-bulbs{gap:10px}.fixture-bulb .control-art{width:36px;height:36px}}\r\n.tile-media-image{position:absolute;inset:0 0 0 auto;width:76%;height:100%;object-fit:cover;object-position:center 30%;opacity:.72;filter:saturate(.72);z-index:0;pointer-events:none}.tile-media-fade{position:absolute;inset:0;background:linear-gradient(90deg,#202722 5%,#202722e8 24%,#20272285 60%,#20272238);z-index:0;pointer-events:none}.tile:has(.tile-media-image) .tile-top,.tile:has(.tile-media-image) .card-copy{position:relative;z-index:2}.dartboard-art{right:16%;top:26%;opacity:.3}.dartboard-art svg{height:120px;width:120px}.dartboard-tile.active .dartboard-art{color:#d3e4ad;opacity:.6;filter:drop-shadow(0 0 18px #b5d49830)}\r\n\n.camera-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:auto;gap:16px;align-content:start}.camera-grid .camera-tile{aspect-ratio:16/9;min-height:0;background:#101714;border-color:#ffffff18}.camera-caption{padding:38px 18px 15px;background:linear-gradient(transparent,#07110bdd)}.camera-caption strong{font-size:15px;font-weight:550;letter-spacing:.1px}.camera-caption small{display:none}.camera-slot{background:#101714}.camera-slot>*{--ha-card-background:#101714;--primary-background-color:#101714;--ha-card-border-width:0;--ha-card-border-radius:0}.camera-slot{color-scheme:dark}@media(max-width:1399px){.camera-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}@media(max-width:600px){.camera-grid{grid-template-columns:1fr}}\r\n\n.design-readings{gap:18px;align-items:center;margin:0 0 16px;font-size:12px;color:#b3beb1}.sensor-reading{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-variant-numeric:tabular-nums}.sensor-reading>svg{height:15px;width:15px;color:#9eae98;flex:none}.design-readings span+span:before,.room-summary span+span:before{content:none;margin:0}.room-summary{display:flex;align-items:center;flex-wrap:wrap;gap:10px}.room-summary .sensor-reading{font-size:11px}.room-summary .sensor-reading>svg{width:13px;height:13px}\r\n\n.camera-caption{inset:0;display:flex;flex-direction:column;justify-content:flex-end;background:linear-gradient(transparent 62%,#07110bdd)}\r\n\n/* Room walkthrough refinements */\n.icon-light-card,.fixture-grid .icon-light-card{flex-direction:column;align-items:center;justify-content:center;gap:6px}\n.light-name{display:block;color:#e1e6dd;font-size:13px;line-height:1.2;text-align:center;overflow-wrap:anywhere}\n.fixture-bulb{display:flex;flex-direction:column;align-items:center;gap:3px}\n.fixture-bulb .light-name{font-size:11px}\n.fixture-bulb.unavailable .light-name{color:#fff}\n.fixture-bulbs{gap:12px 6px}\n.icon-light-card>.control-art{width:clamp(44px,8vh,74px);height:clamp(44px,8vh,74px)}\n.workshop .tile.type-lock.state-locked{background:#24372f;border-color:#72998280}\n.type-lock.state-locked .control-art,.type-lock.state-locked .card-copy small{color:#a2d3ae}\n.type-lock.state-unlocked .card-copy small{color:#efc98d}\n.zone-summary>.session-art{width:64px;height:44px;border-radius:8px;flex:none;object-fit:cover;background:#35443a}\n.session-fallback{display:grid;place-items:center;color:#b9d3bd}\n.session-fallback svg{width:23px;height:23px}\n.garden-music>span:not(.tile-media-fade){position:relative;z-index:1}\n.room-audio-card{width:100%;padding:clamp(20px,3.5vw,48px);grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);grid-template-rows:auto auto auto auto;align-items:center;gap:20px 32px}\n.room-audio-card .radio-deck{grid-area:1 / 1}\n.room-audio-card .audio-playback{grid-area:2 / 1}\n.room-audio-card>.range-label{grid-area:3 / 1;align-self:start}\n.room-audio-card .favourites-title{grid-area:1 / 2;align-self:start;margin-top:8px}\n.room-audio-card .station-list{grid-area:1 / 2 / span 3;margin-top:36px;align-self:start;gap:12px}\n.room-audio-card .station-choice{min-height:84px}\n.room-audio-card>.music-search{grid-area:4 / 2;margin:0}\n.room-audio-card .radio-deck h3{font-size:clamp(21px,2.6vw,34px)}\n.room-audio-card .audio-playback .pill{min-height:48px}\n@media(max-width:760px){.room-audio-card{display:flex;flex-direction:column;align-items:stretch;gap:14px}.room-audio-card .station-list,.room-audio-card .favourites-title{margin:0}.room-audio-card .station-choice{min-height:64px}}\n.camera-grid{min-height:0;height:100%;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:10px}\n.camera-grid .camera-tile{aspect-ratio:auto;min-height:0}\n.camera-grid .camera-caption{padding:8px 10px}\n.camera-grid .camera-caption strong{font-size:clamp(10px,1.3vw,15px)}\n@media(orientation:portrait){.camera-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}\n@media(max-width:500px){.camera-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n.heating-mount{width:100%;max-width:480px;margin:auto}\r\n\n.idle-clock{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(12px,4vh,34px);width:100%;height:var(--panel-height,100dvh);border:0;border-radius:22px;background:radial-gradient(ellipse at 50% 45%,#23302b 0%,#151e1a 58%,#111815 100%);color:#ebe9da;touch-action:manipulation;outline-offset:-6px}\n.idle-clock svg{width:min(60vw,62vh,470px);height:auto;aspect-ratio:1;overflow:visible}\n.idle-clock .hour-mark{stroke:#c3c6aa;stroke-width:1.5}\n.idle-clock .minute-mark{stroke:#637469;stroke-width:.75}\n.clock-numbers{fill:#e2e0cd;text-anchor:middle;dominant-baseline:middle;font-size:10px;font-weight:400}\n.idle-clock [data-clock-hand]{stroke:currentColor;stroke-linecap:round}\n.idle-clock .clock-hour{stroke-width:4.5}\n.idle-clock .clock-minute{stroke-width:2.6}\n.idle-clock .clock-second{stroke:#d5a46e;stroke-width:1}\n.idle-clock .clock-pin{fill:#d5a46e}\n.idle-clock time{font-size:clamp(15px,2.5vw,22px);color:#b1baaa}\r\n\n.garden-theme .garden-grid>.garden-music{grid-column:span 1}\n.garden-grid .garden-light>.control-art{width:clamp(56px,10vh,90px);height:clamp(56px,10vh,90px)}\n.garden-grid .garden-light .light-name{font-size:clamp(13px,1.6vw,17px)}\n.garden-grid .garden-music strong{max-width:100%;overflow-wrap:anywhere}\n.hall-controls{grid-column:1/-1;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:12px;min-height:0}\n.hall-controls .tile{min-width:0}\n@media(max-width:850px){.hall-controls{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr))}}\n@media(max-width:580px){.hall-controls{grid-template-columns:repeat(2,minmax(0,1fr))}}\r\n\n.fixture-overview .fixture-open{position:absolute;inset:0;border:0;border-radius:inherit;background:none;cursor:pointer}\n.fixture-overview .fixture-open:focus-visible{outline-offset:-4px}\n.fixture-overview .fixture-bulbs{position:relative;pointer-events:none}\n.fixture-overview .fixture-bulb{pointer-events:auto;align-self:stretch;justify-content:center;min-width:0;min-height:54px;padding:2px 3px;border:1px solid transparent;border-radius:12px;background:none;touch-action:manipulation}\n.fixture-overview .fixture-bulb:hover:not(:disabled){background:#ffffff0c;border-color:#ffffff14}\n.fixture-overview .fixture-bulb:active:not(:disabled){background:#ffffff14}\r\n\n.live-doorbell{position:fixed;inset:0;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;padding:16px;background:#06100a65;backdrop-filter:none}\n.doorbell-dialog{width:min(660px,100%);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;overflow:auto;border-radius:20px;background:#1a2420;border:1px solid #a4b7a64a;box-shadow:0 20px 72px #0009}\n.live-doorbell .doorbell-dialog header{min-height:0;padding:12px 16px;flex:none}\n.live-doorbell .doorbell-dialog header button{width:44px;height:44px;justify-content:center;padding:0}\n.live-doorbell .doorbell-dialog h2{font-size:20px}\n.live-doorbell .doorbell-dialog .camera-slot{width:100%;max-height:calc(100dvh - 186px);flex:none;aspect-ratio:16/9;background:#101714}\n.live-doorbell .doorbell-dialog .camera-slot>*{width:100%;height:100%;max-height:100%}\n.doorbell-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding:12px 16px}\n.doorbell-status{margin-right:auto;color:#c7d0c1;font-size:13px}\n.doorbell-actions label{display:flex;align-items:center;gap:6px;font-size:13px}\n.doorbell-actions input{width:7ch;min-height:44px;background:#121b16;border:1px solid #ffffff30;border-radius:8px;color:#fff;padding:4px}\n.doorbell-actions .pill{min-height:44px;display:inline-flex;align-items:center;gap:7px}\n.doorbell-actions .doorbell-unlock{background:#e7cc9a;color:#20271f}\r\n\n.doorbell-header-actions{display:flex;align-items:center;gap:8px;margin-left:auto}\n.live-doorbell .doorbell-dialog header .doorbell-unlock{min-height:44px;width:auto;padding:0 12px;white-space:nowrap;background:#e7cc9a;color:#20271f;border:1px solid #e7cc9a}\n.doorbell-header-actions .doorbell-unlock svg{width:18px;height:18px}\n.zone-players .playback-thumbnail{display:grid;place-items:center;position:relative;overflow:hidden;width:52px;height:40px;flex:none;border-radius:8px;background:#304037;color:#b8d6dc}\n.zone-players .playback-thumbnail svg{display:block;width:21px;height:21px}\n.playback-thumbnail img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n.playback-thumbnail img:is(:not([src]),[src=\"\"]){display:none}\r\n\n.christmas-settings{margin:18px 0 24px;padding:10px 14px 14px;border:1px solid #ffffff25;border-radius:12px}\n.christmas-settings legend{padding:0 5px;color:#ead7a7;font-size:13px}\n.christmas-settings label{display:block;margin-top:12px;color:#c5cec3;font-size:13px}\n.christmas-settings .christmas-enable{display:flex;justify-content:space-between;align-items:center;margin:0;min-height:44px;font-size:15px;cursor:pointer}\n.settings-fields .christmas-enable input{width:24px;height:24px;margin:0;accent-color:#deb778;cursor:pointer}\n.top nav .christmas-shortcut{color:#f3daa3}\n.christmas-shortcut svg{width:17px;height:17px}\n.sheet.christmas-sheet{width:min(100%,650px);background:radial-gradient(ellipse at 50% 115%,#3a3823,transparent 63%),#19251f}\n.christmas-trees{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}\n.christmas-tree{\n  display:grid;justify-items:center;align-content:center;gap:6px;min-width:0;\n  padding:clamp(12px,2.4vw,24px) 8px 18px;border:1px solid #89ac932f;border-radius:18px;\n  background:radial-gradient(ellipse at 50% 45%,#2841399c,#13231edf 74%);\n  color:#f2ecdc;text-align:center;touch-action:manipulation;\n  transition:background .2s,border-color .2s,box-shadow .2s;\n}\n.christmas-tree:disabled{opacity:1;cursor:default}\n.christmas-tree:not(:disabled):hover{border-color:#b4c2a777}\n.christmas-tree[aria-pressed=true]{\n  border-color:#e5b9717a;box-shadow:inset 0 0 36px #c7953321;\n  background:radial-gradient(ellipse at 50% 47%,#76713d70,#18312a 77%);\n}\n.christmas-tree strong{font-size:clamp(13px,2vw,19px);line-height:1.2}\n.christmas-tree small{color:#b9c6b6;min-height:2.6em;font-size:clamp(10px,1.4vw,13px)}\n.christmas-tree[aria-pressed=true] small{color:#f0d5a1}\n.christmas-illustration{position:relative;width:min(100%,170px);aspect-ratio:5/6;margin-bottom:4px}\n.christmas-illustration>span,.christmas-bulb{position:absolute}\n.christmas-trunk{inset:80% 44% 8%;border-radius:0 0 5px 5px;background:linear-gradient(90deg,#674339,#ac785b 55%,#50362d)}\n.christmas-branches{\n  inset:11% 6% 12%;\n  clip-path:polygon(50% 0,65% 28%,60% 29%,76% 50%,68% 49%,87% 73%,77% 72%,100% 96%,74% 100%,62% 95%,48% 100%,30% 95%,23% 99%,0 96%,23% 72%,13% 73%,32% 49%,24% 50%,40% 29%,35% 28%);\n  background:repeating-linear-gradient(156deg,transparent 0 8px,#bed9b90d 8px 9px,transparent 10px 17px),\n    linear-gradient(157deg,#5e8c72,#345f50 47%,#234337);\n}\n.tree-2 .christmas-branches{background:repeating-linear-gradient(162deg,transparent 0 9px,#bed9b917 9px 10px,transparent 11px 17px),linear-gradient(164deg,#658677,#415e52 49%,#2f4c41)}\n.christmas-star{inset:0 41% auto;aspect-ratio:1;z-index:1;filter:drop-shadow(0 2px 2px #0a1513)}\n.christmas-star::before{content:\"\";position:absolute;inset:0;background:#97835e;clip-path:polygon(50% 0,63% 34%,100% 38%,72% 63%,79% 100%,50% 81%,20% 100%,28% 63%,0 38%,37% 34%)}\n.christmas-bulb{left:var(--x);top:var(--y);width:var(--bulb-size);height:var(--bulb-size);border-radius:50%;background:#b6a782;opacity:.45;transform:translate(-50%,-50%)}\n.tree-2 .christmas-bulb:nth-of-type(3n){background:#c18492}\n.christmas-tree[aria-pressed=true] .christmas-star{filter:drop-shadow(0 0 8px #ffc76aaa)}\n.christmas-tree[aria-pressed=true] .christmas-star::before{background:#ffe2a1}\n.christmas-tree[aria-pressed=true] .christmas-bulb{opacity:1;background:#ffe4a1;box-shadow:0 0 9px 3px #efb75eae}\n.christmas-tree.tree-2[aria-pressed=true] .christmas-bulb:nth-of-type(3n){background:#ffc7d2;box-shadow:0 0 9px 2px #f17f92af}\n@media(max-width:420px){.top nav .christmas-shortcut{gap:3px}.christmas-trees{gap:8px}}\n@media(prefers-reduced-motion:reduce){.christmas-tree{transition:none}}\n.sheet.christmas-wide{width:min(100%,940px)}\n.christmas-four{grid-template-columns:repeat(4,minmax(0,1fr))}\n.christmas-four .christmas-illustration{width:min(100%,145px)}\n.christmas-sheet header{gap:10px}\n.christmas-sheet .christmas-off{margin-left:auto;min-height:44px;white-space:nowrap}\n.christmas-sheet .christmas-off svg{width:17px;height:17px}\n.christmas-sheet .christmas-off:disabled{opacity:.48;cursor:default}\n.christmas-facade{inset:44% 15% 13%;border-radius:3px 3px 5px 5px;background:linear-gradient(135deg,#64776e,#374d45);box-shadow:inset 0 0 0 1px #a9baaa37}\n.christmas-roof{inset:14% 10% 51%;clip-path:polygon(50% 0,100% 100%,91% 100%,50% 17%,9% 100%,0 100%);background:linear-gradient(#b5c5b5,#637a70)}\n.christmas-window{position:absolute;left:21%;top:26%;width:23%;height:29%;border:1px solid #a9baaa8c;border-radius:3px;background:linear-gradient(90deg,transparent 47%,#a9baaa90 47% 53%,transparent 53%),linear-gradient(transparent 47%,#a9baaa90 47% 53%,transparent 53%),#314640}\n.christmas-door{position:absolute;right:19%;bottom:0;width:24%;height:54%;border:1px solid #a9baaa89;border-radius:4px 4px 0 0;background:#2a3a36}\n.christmas-snow{inset:84% 8% 11%;border-radius:60% 40% 30% 50%;background:linear-gradient(90deg,transparent,#8fa99c91 20% 80%,transparent)}\n.garage .christmas-facade{inset:53% 12% 13%}\n.garage .christmas-roof{inset:33% 8% 44%;clip-path:polygon(23% 0,77% 0,100% 100%,0 100%);background:linear-gradient(#92a89c,#4c655a)}\n.garage .christmas-window{display:none}\n.garage .christmas-door{inset:auto 13% 0;width:auto;height:78%;background:repeating-linear-gradient(#344945 0 4px,#72897d 5px 6px)}\n.christmas-tree:is(.house,.garage)[aria-pressed=true] .christmas-bulb:nth-of-type(3n){background:#ffabb5;box-shadow:0 0 8px 2px #f37789ac}\n.christmas-tree:is(.house,.garage)[aria-pressed=true] .christmas-bulb:nth-of-type(3n+1){background:#b8f5c5;box-shadow:0 0 8px 2px #8be3a2a9}\n@media(max-width:760px){.christmas-four{grid-template-columns:repeat(2,minmax(0,1fr))}.christmas-four .christmas-illustration{width:min(100%,112px)}}\n";
const html = escapeHtml;
class LiveWallPanel extends HTMLElement {
  constructor() {
    super();this.attachShadow({mode:'open'});
    this.registry={areas:[],devices:[],entities:[]};this.rooms=[];this.cameras=new Map();this.modal=null;
    this.bell=createDoorbellController({show:camera=>this.showDoorbell(camera),hide:()=>this.hideDoorbell()});
    this.shadowRoot.addEventListener('click',e=>this.click(e));
    this.shadowRoot.addEventListener('keydown',event=>{
      if(!this.bellCamera)return;
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();this.bell.close();return;}
      if(event.key!=='Tab')return;
      const controls=[...this.shadowRoot.querySelectorAll('.doorbell-dialog button:not(:disabled),.doorbell-dialog input')];
      const first=controls[0],last=controls.at(-1),focused=this.shadowRoot.activeElement;
      if(event.shiftKey && focused===first){event.preventDefault();last?.focus();}
      if(!event.shiftKey && focused===last){event.preventDefault();first?.focus();}
    });
    for(const event of ['pointerdown','keydown','wheel'])this.shadowRoot.addEventListener(event,()=>this.resetIdleTimer(),{passive:true});
    this.shadowRoot.addEventListener('change',e=>this.change(e));
    this.shadowRoot.addEventListener('pointerdown',e=>this.pointerDown(e));
    this.shadowRoot.addEventListener('pointerdown',e=>this.startGesture(e));
    this.shadowRoot.addEventListener('input',e=>{const t=e.target;if(t.matches('input[type=range]')){t.style.setProperty('--level',`${t.value}%`);const out=t.closest('label')?.querySelector('output');if(out)out.textContent=t.value+(t.dataset.control==='hue'?'°':'%');if(t.dataset.control==='hue')this.shadowRoot.querySelector('.colour-pad')?.style.setProperty('--hue',t.value);}});
    this.shadowRoot.addEventListener('keydown',e=>{if(e.key==='Escape' && this.modal){this.modal=this.modal.returnTo || null;this.render();}if(e.key==='Enter' && e.shiftKey){const t=e.target.closest('[data-item]'),i=t&&this.item(t.dataset.item);if(i&&(i.type!=='light'||i.fixtures||i.entities.some(id=>supportsLightSettings(this.state(id))))){e.preventDefault();this.openItem(i);}}if(e.target.matches('[data-temperature-dial]') && ['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){e.preventDefault();this.adjustTemperature(['ArrowUp','ArrowRight'].includes(e.key)?1:-1);}});
    this.shadowRoot.addEventListener('pointerup',()=>clearTimeout(this.holdTimer));
    this.shadowRoot.addEventListener('pointercancel',()=>clearTimeout(this.holdTimer));
    this.shadowRoot.addEventListener('pointermove',e=>{if(this.holdStart && Math.hypot(e.clientX-this.holdStart.x,e.clientY-this.holdStart.y)>12)clearTimeout(this.holdTimer);});
    this.shadowRoot.addEventListener('contextmenu',e=>{if(e.target.closest('[data-item],[data-room],[data-shortcut]'))e.preventDefault();});
  }
  setConfig(config) {
    this.config=config;this.key=`wall-panel:preferences:v1:${config.profile || 'default'}`;
    this.style.setProperty('--panel-height',config.fullscreen?'100dvh':'calc(100dvh - 56px)');
    this.prefs=loadPreferences(localStorage,this.key);
    this.prefs.id ||= globalThis.crypto?.randomUUID?.() || `screen-${Date.now()}`;
    this.prefs.shortcuts ??= [...(config.shortcuts || [])];this.prefs.climate ||= {};this.roomId=this.prefs.start_room || config.start_room;
    try{
      const saved=sessionStorage.getItem(this.refreshViewKey());
      if(saved){
        const view=JSON.parse(saved);
        if(view.startRoom===this.roomId){
          this.roomId=view.room || this.roomId;
          this.screen=['rooms','cctv'].includes(view.screen)?view.screen:null;
        }
      }
    }catch{/* Refresh still works without session storage. */}
    this.prefs.climate_targets ||= {};
    if(!this.prefs.design_version){if(!this.prefs.shortcuts.length)this.prefs.shortcuts=[...(config.shortcuts || [])];this.prefs.design_version=1;}
    this.save();this.render();this.resetIdleTimer();
  }
  set hass(value) {
    const previous=this._hass;this._hass=value;
    if(!this.config)return;
    if(!this.loaded && !this.loading)this.discover();
    this.subscribe();
    const doorbell=this.prefs.doorbell_entity || this.config.doorbell_entity;
    if(doorbell && bellChanged(previous?.states[doorbell],value.states[doorbell]))this.ring();
    let climateChanged=false;
    for(const state of Object.values(value.states))if(state.entity_id.startsWith('climate.') && !unavailable(state) && state.state!=='off'){
      if(this.prefs.climate[state.entity_id]!==state.state){this.prefs.climate[state.entity_id]=state.state;climateChanged=true;}
      if(Number.isFinite(state.attributes.temperature) && this.prefs.climate_targets[state.entity_id]!==state.attributes.temperature){this.prefs.climate_targets[state.entity_id]=state.attributes.temperature;climateChanged=true;}
    }
    if(climateChanged)this.save();
    for(const card of this.cameras.values())card.hass=value;
    if(this.heatingCard?.isConnected)this.heatingCard.hass=value;
    this.rooms=roomModel(value,this.registry,this.config);
    const season=this.config.christmas_time_entity;
    if(season && previous?.states[season]?.state!==value.states[season]?.state)this.syncChristmasTime();
    if(this.modal?.kind==='christmas')this.updateChristmasDevices();
    // Camera cards must stay connected while video plays. HA may send hundreds
    // of unrelated entity updates; never remount the doorbell stream for those.
    if(this.bellCamera){
      const lock=this.config.doorbell_lock;
      if(lock && previous?.states[lock]?.state!==value.states[lock]?.state)this.updateDoorbellActions();
      return;
    }
    if(this.screen==='cctv' || this.modal?.kind==='camera')return;
    const visible=this.screen==='rooms'?this.rooms:this.rooms.filter(r=>r.id===this.roomId || r.name===this.roomId);
    const ids=[...visible.flatMap(r=>[...r.controls,...r.sensors]),...this.rooms.flatMap(r=>r.controls.filter(id=>id.startsWith('media_player.'))),...Object.values(this.config.audio_routes || {}).map(r=>r.player),...Object.values(this.config.music_assistant_players || {}),...this.rooms.flatMap(r=>r.controls.map(id=>value.states[id]?.attributes.companion_entity_id).filter(Boolean)),...(this.modal?.kind==='entity'?this.item(this.modal.id)?.entities || []:[])];
    const displayAttributes=['brightness','rgb_color','rgbw_color','color_temp_kelvin','supported_color_modes','current_position','temperature','current_temperature','fan_mode','hvac_action','source','source_list','media_title','media_artist','media_album_name','entity_picture','media_image_url','media_image_url_local','companion_entity_id','group_members','selected_source_kind'];
    const signature=JSON.stringify(ids.map(id=>{const s=value.states[id];return s?[id,s.state,...displayAttributes.map(key=>s.attributes[key])]:[id];}));
    if(this.signature===signature)return;
    this.signature=signature;
    // Keep text edits and sliders intact while HA pushes unrelated updates.
    if(!this.shadowRoot.activeElement?.matches('input,select') && !this.holding){
      if(!this.refreshHallControls())this.render();
    }
  }
  get hass(){return this._hass;}
  connectedCallback(){if(this._hass)this.subscribe();this.resetIdleTimer();}
  disconnectedCallback(){this.unsubscribe?.();this.unsubscribe=null;this.subscription=null;this.stopDashboardUpdates?.();this.stopDashboardUpdates=null;this.dashboardSubscription=null;clearTimeout(this.refreshTimer);this.refreshTimer=null;clearTimeout(this.holdTimer);clearTimeout(this.idleTimer);clearInterval(this.clockTimer);this.idle=false;this.bell.dispose();}
  resetIdleTimer(){
    clearTimeout(this.idleTimer);
    const minutes=Number(this.prefs?.idle_minutes ?? 5);
    if(this.isConnected && !this.idle && minutes>0)this.idleTimer=setTimeout(()=>{
      if(this.bellCamera || this.modal || this.holding){this.resetIdleTimer();return;}
      this.showClock();
    },minutes*60_000);
  }
  showClock(){
    this.modal=null;
    this.held=null;
    this.idle=true;
    clearTimeout(this.idleTimer);
    clearInterval(this.clockTimer);
    this.render();
    this.shadowRoot.querySelector('[data-action="clock-wake"]')?.focus();
    this.clockTimer=setInterval(()=>this.updateClock(),1000);
  }
  updateClock(){
    const clock=this.shadowRoot.querySelector('.idle-clock');
    if(!clock)return;
    const now=new Date();
    const angles=[(now.getHours()%12)*30+now.getMinutes()/2,now.getMinutes()*6+now.getSeconds()/10,now.getSeconds()*6];
    clock.querySelectorAll('[data-clock-hand]').forEach((hand,i)=>hand.setAttribute('transform',`rotate(${angles[i]} 100 100)`));
    const time=now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
    clock.setAttribute('aria-label',`${time}. Resume wall panel`);
    clock.querySelector('time').textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  }
  wakeClock(){
    this.idle=false;
    clearInterval(this.clockTimer);
    this.resetIdleTimer();
  }
  async subscribe(){
    this.subscribeDashboardUpdates();
    if(this.subscription || this.unsubscribe || !this.isConnected || !this.hass?.connection)return;
    this.subscription=this.hass.connection.subscribeEvents(()=>this.ring(),DOORBELL_EVENT);
    try{const unsubscribe=await this.subscription;if(!this.isConnected)unsubscribe();else this.unsubscribe=unsubscribe;}
    catch(e){this.error=`Doorbell event connection: ${e.message}`;}
    finally{this.subscription=null;}
  }
  refreshViewKey(){return `${this.key}:refresh-view:${location.pathname}`;}
  rememberView(){
    try{
      const startRoom=this.prefs.start_room || this.config.start_room;
      sessionStorage.setItem(this.refreshViewKey(),JSON.stringify({startRoom,room:this.roomId,screen:this.screen}));
    }catch{/* Fall back to the configured start room. */}
  }
  async subscribeDashboardUpdates(){
    const connection=this.hass?.connection;
    if(this.dashboardSubscription || this.stopDashboardUpdates || !this.isConnected || !connection)return;
    const subscription=connection.subscribeEvents(event=>{
      const path=location.pathname.split('/')[1];
      const updated=event.data?.url_path;
      if(updated===path || updated===`${path}/resources` || updated===null && path==='lovelace')this.scheduleDashboardRefresh();
    },'lovelace_updated');
    this.dashboardSubscription=subscription;
    try{
      const stop=await subscription;
      if(this.isConnected && this.dashboardSubscription===subscription)this.stopDashboardUpdates=stop;
      else stop();
    }catch{/* The panel still works where this event is unavailable. */}
  }
  scheduleDashboardRefresh(){
    const query=new URLSearchParams(location.search);
    if(this.refreshTimer || query.has('edit') || query.has('disable_km'))return;
    this.refreshTimer=setTimeout(()=>{
      this.refreshTimer=null;
      if(!this.isConnected)return;
      if(this.bellCamera || this.bellUnlocking || this.modal || this.holding){this.scheduleDashboardRefresh();return;}
      location.reload();
    },1200);
  }
  async discover(){
    this.loading=true;
    try{
      const [areas,devices,entities]=await Promise.all(['config/area_registry/list','config/device_registry/list','config/entity_registry/list'].map(type=>this.hass.callWS({type})));
      this.registry={areas,devices,entities};this.loaded=true;this.rooms=roomModel(this.hass,this.registry,this.config);
    }catch(e){this.error=`Room discovery failed: ${e.message}`;}
    finally{this.loading=false;this.render();}
  }
  save(){try{localStorage.setItem(this.key,JSON.stringify(this.prefs));}catch{this.error='This browser cannot save screen preferences.';}}
  ring(){try{this.bell.ring(this.prefs.doorbell_camera || this.config.doorbell_camera,this.config.doorbell_seconds);}catch(e){this.error=e.message;this.render();}}
  showDoorbell(camera){
    if(this.bellCamera===camera && this.shadowRoot.querySelector('.live-doorbell'))return;
    this.bellFocus=this.shadowRoot.activeElement;
    this.bellCamera=camera;
    this.bellConfirm=false;
    this.bellMessage='';
    if(this.idle){this.wakeClock();this.render();}
    else{
      this.shadowRoot.querySelector('.live-doorbell')?.remove();
      this.shadowRoot.querySelector('.panel')?.setAttribute('inert','');
      const overlay=document.createElement('template');
      overlay.innerHTML=this.doorbellHtml();
      this.shadowRoot.append(overlay.content);
      this.mountCameras();
    }
    this.shadowRoot.querySelector('[data-action="bell-close"]')?.focus();
  }
  hideDoorbell(){
    this.bellCamera=null;
    this.shadowRoot.querySelector('.live-doorbell')?.remove();
    this.shadowRoot.querySelector('.panel')?.removeAttribute('inert');
    this.bellFocus?.focus();
    this.bellFocus=null;
    this.resetIdleTimer();
  }
  updateDoorbellActions(focus){
    const dialog=this.shadowRoot.querySelector('.doorbell-dialog');
    if(!dialog)return;
    dialog.querySelector('.doorbell-unlock-control').innerHTML=this.doorbellUnlockHtml();
    dialog.querySelector('.doorbell-actions').innerHTML=this.doorbellActionsHtml();
    if(focus)dialog.querySelector(focus)?.focus();
  }
  async unlockDoorbellDoor(){
    const lock=this.config.doorbell_lock;
    const state=this.state(lock);
    if(!this.bellCamera || !this.bellConfirm || this.bellUnlocking || !lock?.startsWith('lock.') || state?.state!=='locked')return;
    const overlay=this.shadowRoot.querySelector('.live-doorbell');
    const code=overlay?.querySelector('[data-bell-code]');
    if(code && !code.reportValidity())return;
    const data=code?{code:code.value}:{};
    this.bellUnlocking=true;
    this.bellConfirm=false;
    this.updateDoorbellActions();
    try{
      await this.hass.callService('lock','unlock',{entity_id:lock,...data});
      if(overlay?.isConnected)this.bellMessage='Unlock requested';
    }catch(e){
      if(overlay?.isConnected)this.bellMessage=e.message || 'Could not unlock the door.';
    }finally{
      this.bellUnlocking=false;
      this.updateDoorbellActions();
    }
  }
  async call(domain,service,ids,data={}) {
    if(ids)ids=Array.isArray(ids)?ids.map(id=>this.entity(id)):this.entity(ids);
    if(data.group_members)data={...data,group_members:data.group_members.map(id=>this.entity(id))};
    try{await this.hass.callService(domain,service,{...data,...(ids?{entity_id:ids}:{})});return true;}
    catch(e){this.error=e.message || String(e);this.render();return false;}
  }
  entity(id){if(typeof id==='string' && /^(audio|video):/.test(id)){const [role,...room]=id.split(':');return this.rooms.find(r=>r.id===room.join(':'))?.[role] || id;}return id;}
  state(id){return this.hass?.states[this.entity(id)];}
  items(room){
    const groups=(room.groups || []).map((g,i)=>({...g,id:`group:${room.id}:${i}`,name:g.label || g.name,type:g.type,entities:g.entities || []}));
    const grouped=new Set(groups.flatMap(g=>g.entities));
    const roles=['audio','video'].filter(role=>room[role] && this.state(room[role])).map(role=>({id:`${role}:${room.id}`,role,name:role==='video'?`${room.name} TV`:(this.config.entity_names?.[room[role]] || `${room.name} Audio`),type:'media_player',entities:[room[role]]}));
    return [...groups,...roles,...room.controls.filter(id=>!grouped.has(id) && !roles.some(r=>r.entities.includes(id))).map(id=>({id,name:this.config.entity_names?.[id] || label(this.state(id)),type:entityType(this.state(id)),entities:[id],...(this.config.entity_options?.[id] || {})}))];
  }
  item(id){let item=this.rooms.flatMap(r=>[...this.items(r),...(this.lightingGroup?[this.lightingGroup(r)]:[])]).find(i=>i.id===id);if(!item && this.hass?.states[id] && domains.has(entityType(this.hass.states[id]))){const s=this.hass.states[id];item={id,name:this.config.entity_names?.[id] || label(s),type:entityType(s),entities:[id],...(id.startsWith('media_player.')?{role:s.attributes.selected_source_kind==='watch'?'video':'audio'}:{})};}return item?.type==='climate' && this.modal?.id===id && item.heating_zones?.includes(this.modal.selectedClimate)?{...item,entities:[this.modal.selectedClimate]}:item;}
  itemState(item){
    const states=item.entities.map(id=>this.state(id)).filter(Boolean),first=states.find(s=>!unavailable(s)) || states[0];
    if(!first)return {state:'unavailable',attributes:{}};
    if(states.length===1){let s=mediaRoleState(first,item.role,this.rooms.find(r=>r.id===item.id.split(':').slice(1).join(':')));const route=this.config.audio_routes?.[item.entities[0]];const companion=this.state(s.attributes.companion_entity_id);if(playbackVisible(s) && playbackVisible(companion))s=playbackWithCompanion(s,companion);if(item.role!=='video' && route && s.attributes.source===route.source){const ma=this.state(this.config.music_assistant_players?.[route.player]);s=playbackWithCompanion(s,ma&&playbackVisible(ma)?ma:this.state(route.player));}return s;}
    const active=states.some(s=>['on','open','opening'].includes(s.state));
    const moving=states.find(s=>s.state==='opening' || s.state==='closing')?.state;
    const positions=states.map(s=>s.attributes.current_position).filter(Number.isFinite);
    return {...first,state:item.type==='cover'?(moving || (active?'open':'closed')):(active?'on':'off'),attributes:{...first.attributes,...(positions.length?{current_position:Math.round(positions.reduce((a,b)=>a+b,0)/positions.length)}:{})}};
  }
  readings(room){
    const r=roomReadings(room,this.hass.states);
    return [[r.temperature,'climate',r.temperature&&`${r.temperature.value.toFixed(1)}${r.temperature.unit}`,'Temperature'],[r.humidity,'humidity',r.humidity&&`${r.humidity.value}${r.humidity.unit}`,'Humidity'],[r.illuminance,'sunlight',r.illuminance&&`${Math.round(r.illuminance.value)} ${r.illuminance.unit}`,'Light level'],[r.lights.total,'light',`${r.lights.on}/${r.lights.total}`,'Lights on']].filter(([available])=>available).map(([,glyph,value,name])=>`<span class="sensor-reading" aria-label="${html(name)}: ${html(value)}">${icon(glyph)}<span>${html(value)}</span></span>`).join('');
  }
  button(action,text,extra=''){return `<button data-action="${action}" ${extra}>${text}</button>`;}
  card(item){
    const s=this.itemState(item),a=s.attributes,on=!['off','closed','locked','idle','standby','unavailable','unknown'].includes(s.state);
    const type=item.type,art=['light','cover','lock'].includes(type)?controlArtwork({type:type==='cover'?'blinds':type,label:item.name},s):`<span class="live-symbol">${icon(type==='media_player'?'music':type==='climate'?'climate':type==='camera'?'camera':'power')}</span>`;
    let detail=s.state.replaceAll('_',' ');
    if(type==='cover' && Number.isFinite(a.current_position))detail=`${a.current_position}% open`;
    if(type==='climate')detail=s.state==='off'?'Off':`${a.temperature ?? a.target_temp_low ?? '–'}° · ${s.state.replaceAll('_',' ')}`;
    if(type==='media_player')detail=a.media_title || a.source || detail;
    return `<button class="live-tile ${on?'active':''} ${type} ${html(s.state)}" data-item="${html(item.id)}" ${unavailable(s)?'disabled':''}>${art}<strong>${html(item.name)}</strong><span class="live-detail">${html(detail)}</span></button>`;
  }
  render(){
    if(!this.config)return;
    const room=this.rooms.find(r=>r.id===this.roomId || r.name===this.roomId) || this.rooms[0];
    if(room)this.roomId=room.id;
    const scroll=this.shadowRoot.querySelector('.live-main')?.scrollTop || 0;
    const shortcuts=this.prefs.shortcuts.map(id=>this.rooms.find(r=>r.id===id)).filter(Boolean);
    const playing=Object.values(this.hass?.states || {}).find(s=>s.entity_id.startsWith('media_player.') && s.state==='playing');
    this.shadowRoot.innerHTML=`<style>${liveStyle}</style><div class="live-shell"><header class="live-header"><h1>${html(room?.name || 'Rooms')}</h1><nav>${shortcuts.map(r=>`<button data-shortcut="${html(r.id)}" class="${r.id===this.roomId?'selected':''}">${html(r.name)}</button>`).join('')}</nav><div class="live-tools">${this.button('rooms',icon('rooms')+'<span>Rooms</span>')}${this.button('cctv',icon('camera')+'<span>CCTV</span>')}${this.config.guest_wifi?this.button('wifi',icon('wifi'),'aria-label="Guest Wi-Fi"'):''}${this.button('settings','<span aria-hidden="true">⚙</span>','aria-label="Screen settings"')}</div></header>
      <main class="live-main">${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}
      ${room?`<div class="live-readings">${this.readings(room)}</div>${room.cameras?.length?`<div class="live-camera-grid room-cameras">${room.cameras.map(id=>`<div class="camera-slot" data-camera="${html(id)}"></div>`).join('')}</div>`:''}<div class="live-grid">${this.items(room).filter(i=>i.type!=='camera' || !room.cameras?.includes(i.id)).map(i=>this.card(i)).join('')}</div>${room.off_entities?.length?this.button('room-off',icon('power')+` ${html(room.name)} Off`):''}`:`<p>${this.loading?'Finding rooms in Home Assistant…':'No room devices found. Assign devices to HA areas, or configure room entities.'}</p>`}</main>
      <footer class="live-footer">${playing?`<button data-item="${html(playing.entity_id)}">${icon('music')}<span><strong>${html(playing.attributes.media_title || playing.attributes.source || label(playing))}</strong><small>${html(playing.attributes.media_artist || label(playing))}</small></span>${icon('chevron')}</button>`:''}</footer></div>
      ${this.modal?this.modalHtml():''}${this.bellCamera?`<div class="live-doorbell" role="dialog" aria-modal="true" aria-label="Front door"><header><h2>Front door</h2>${this.button('bell-close',icon('close')+' Close')}</header><div class="camera-slot" data-camera="${html(this.bellCamera)}"></div></div>`:''}`;
    this.shadowRoot.querySelector('.live-main').scrollTop=scroll;
    this.mountCameras();
  }
  modalHtml(){
    const kind=this.modal.kind;let title='',body='';
    if(kind==='rooms'){title='Rooms';body=`<div class="live-room-grid">${this.rooms.map(r=>`<button data-room="${html(r.id)}"><strong>${html(r.name)}</strong><div class="live-readings">${this.readings(r)}</div></button>`).join('')}</div><p class="live-hint">Hold a room to add it to your shortcuts.</p>`;}
    if(kind==='cctv'){title='CCTV';body=`<div class="live-camera-grid">${Object.values(this.hass.states).filter(s=>s.entity_id.startsWith('camera.') && !unavailable(s)).map(s=>`<section><h3>${html(label(s))}</h3><div class="camera-slot" data-camera="${html(s.entity_id)}"></div></section>`).join('') || '<p>No available cameras in Home Assistant.</p>'}</div>`;}
    if(kind==='settings'){title='Screen settings';body=this.settingsHtml();}
    if(kind==='wifi'){const w=this.config.guest_wifi;title='Guest Wi-Fi';const qr=qrcode(0,'M');qr.addData(`WIFI:T:${w.security || 'nopass'};S:${escapedWifi(w.ssid)};${w.password?`P:${escapedWifi(w.password)};`:''};`);qr.make();body=`<div class="live-wifi">${qr.createSvgTag({scalable:true,margin:4})}<h3>${html(w.ssid)}</h3>${w.portal_password?`<p>After joining, enter this on the sign-in page</p><strong class="portal-password">${html(w.portal_password)}</strong>`:''}</div>`;}
    if(kind==='entity'){
      const item=this.item(this.modal.id);if(!item)return '';const s=this.itemState(item);title=item.name;
      body=this.controlsHtml(item,s);
    }
    return `<div class="live-scrim"><section class="live-dialog ${['rooms','cctv'].includes(kind)?'wide':''}" role="dialog" aria-modal="true" aria-label="${html(title)}"><header><h2>${html(title)}</h2>${this.button('close',icon('close'),'aria-label="Close"')}</header><div class="live-dialog-body">${body}</div></section></div>`;
  }
  select(name,options,current){return `<select data-setting="${name}">${options.map(o=>{const [value,text]=Array.isArray(o)?o:[o,o];return `<option value="${html(value)}" ${value===current?'selected':''}>${html(text)}</option>`;}).join('')}</select>`;}
  get christmasTime(){
    const entity=this.config.christmas_time_entity;
    return entity?this.state(entity)?.state==='on':this.prefs.christmas_time ?? (this.config.christmas_time===true);
  }
  christmasPlug(tree){return this.config.christmas_trees?.[tree]?.entity || this.prefs.christmas_plugs?.[tree] || '';}
  christmasTreeName(tree){return this.config.christmas_trees?.[tree]?.name || `Christmas Tree ${tree}`;}
  christmasSettings(){
    const entity=this.config.christmas_time_entity,state=this.state(entity)?.state;
    const disabled=entity && state!=='on' && state!=='off';
    const toggle=`<label class="christmas-enable">Christmas time${entity?' (all screens)':''}<input type="checkbox" role="switch" data-setting="christmas_time" ${this.christmasTime?'checked':''} ${disabled?'disabled':''}></label>`;
    const assignableTrees=['1','2'].filter(tree=>!this.config.christmas_trees?.[tree]?.entity);
    if(!this.christmasTime || !assignableTrees.length)return `<fieldset class="christmas-settings"><legend>Christmas</legend>${toggle}</fieldset>`;
    const switches=Object.values(this.hass?.states || {}).filter(s=>entityType(s)==='switch')
      .sort((a,b)=>label(a).localeCompare(label(b)));
    const plugs=assignableTrees.map(tree=>{
      const current=this.christmasPlug(tree),other=this.christmasPlug(tree==='1'?'2':'1');
      const choices=switches.filter(s=>s.entity_id!==other)
        .map(s=>[s.entity_id,`${label(s)} · ${s.entity_id}`]);
      if(current && !choices.some(([id])=>id===current))choices.push([current,`${current} · Unavailable`]);
      return `<label>${html(this.christmasTreeName(tree))}${this.select(`christmas_plug_${tree}`,[['','Choose a plug'],...choices],current)}</label>`;
    }).join('');
    return `<fieldset class="christmas-settings"><legend>Christmas</legend>${toggle}${plugs}</fieldset>`;
  }
  christmasDevices(){
    const trees=['1','2'].map(tree=>({key:`tree-${tree}`,tree,id:this.christmasPlug(tree),name:this.christmasTreeName(tree)}));
    const outdoors=['house','garage'].flatMap(key=>{
      const device=this.config.christmas_outdoor_lights?.[key];
      return device?.entity?[{key,id:device.entity,name:device.name || (key==='house'?'Outside House Lights':'Outside Garage Lights')}]:[];
    });
    return [...trees,...outdoors].map(device=>{
      const domain=device.id.split('.')[0],state=this.state(device.id)?.state;
      const enabled=['switch','light'].includes(domain) && ['on','off'].includes(state);
      return {...device,domain,enabled,on:enabled && state==='on',
        text:!device.id?'Assign a plug in Settings':enabled?(state==='on'?'On':'Off'):'Unavailable'};
    });
  }
  updateChristmasDevices(){
    const devices=this.christmasDevices();
    for(const button of this.shadowRoot.querySelectorAll('[data-christmas-device]')){
      const device=devices.find(item=>item.key===button.dataset.christmasDevice);
      if(!device)continue;
      const {on,enabled,text}=device;
      if(button.getAttribute('aria-pressed')!==String(on))button.setAttribute('aria-pressed',String(on));
      button.disabled=!enabled;
      const status=button.querySelector('small');
      if(status.textContent!==text)status.textContent=text;
    }
    const allOff=this.shadowRoot.querySelector('[data-action="christmas-off"]');
    if(allOff)allOff.disabled=this.christmasPoweringOff || !devices.some(device=>device.on);
  }
  async christmasOff(){
    if(this.christmasPoweringOff)return;
    const ids=[...new Set(this.christmasDevices().filter(device=>device.on).map(device=>device.id))];
    if(!ids.length)return;
    this.christmasPoweringOff=true;
    this.updateChristmasDevices();
    try{await this.call('homeassistant','turn_off',ids);}
    finally{this.christmasPoweringOff=false;this.updateChristmasDevices();}
  }
  syncChristmasTime(){
    const shortcut=this.shadowRoot.querySelector('[data-action="christmas"]');
    if(!this.christmasTime){
      shortcut?.remove();
      if(this.modal?.kind==='christmas'){
        this.modal=null;
        this.shadowRoot.querySelector('.christmas-sheet')?.closest('.layer')?.remove();
      }
    }else if(!shortcut){
      this.shadowRoot.querySelector('[data-action="cctv"]')?.insertAdjacentHTML('afterend',this.christmasShortcut());
    }
    const settings=this.shadowRoot.querySelector('.christmas-settings');
    if(settings){
      const focused=settings.contains(this.shadowRoot.activeElement);
      settings.outerHTML=this.christmasSettings();
      if(focused)this.shadowRoot.querySelector('[data-setting="christmas_time"]')?.focus();
    }
  }
  settingsHtml(){
    const choices=domain=>Object.values(this.hass.states).filter(s=>domain.includes(entityType(s))).map(s=>[s.entity_id,label(s)]);
    const inventory=this.rooms.map(r=>({id:r.id,name:r.name,controls:r.controls.map(id=>({id,name:label(this.state(id)),modes:this.state(id).attributes.supported_color_modes,...(id.startsWith('media_player.')?{platform:this.registry.entities.find(e=>e.entity_id===id)?.platform,sources:this.state(id).attributes.source_list,features:this.state(id).attributes.supported_features,group:this.state(id).attributes.group_members}:{})})),sensors:r.sensors}));
    const assigned=new Set(this.rooms.flatMap(r=>r.controls));
    const unassigned=Object.values(this.hass.states).filter(s=>['media_player','climate','cover','lock'].includes(entityType(s)) && !assigned.has(s.entity_id)).map(s=>({id:s.entity_id,name:label(s),platform:this.registry.entities.find(e=>e.entity_id===s.entity_id)?.platform}));
    return `<label>Screen name<input data-pref="name" value="${html(this.prefs.name || '')}" placeholder="e.g. Hall screen"></label><label>Start room${this.select('start_room',this.rooms.map(r=>[r.id,r.name]),this.prefs.start_room || this.roomId)}</label><label>Doorbell signal${this.select('doorbell_entity',[['','Choose entity'],...choices(['event','binary_sensor'])],this.prefs.doorbell_entity || this.config.doorbell_entity || '')}</label><label>Doorbell camera${this.select('doorbell_camera',[['','Choose camera'],...choices(['camera'])],this.prefs.doorbell_camera || this.config.doorbell_camera || '')}</label><label>Idle clock${this.select('idle_minutes',[['0','Off'],['1','After 1 minute'],['5','After 5 minutes'],['10','After 10 minutes'],['30','After 30 minutes']],String(this.prefs.idle_minutes ?? 5))}</label>${this.button('clock-preview','Preview clock','class="pill"')}<label>CCTV grid${this.select('camera_grid_mode',[['live','Live feeds'],['snapshots','Refreshing snapshots']],this.prefs.camera_grid_mode || 'live')}</label><p class="live-hint">Saved on this device. Hold a top shortcut to remove it.</p><details><summary>Room discovery</summary><p>${this.rooms.length} rooms · ${this.registry.entities.length} registered entities</p><p>Missing readings need a temperature, humidity or illuminance sensor assigned to the room in Home Assistant.</p><pre data-inventory>${html(JSON.stringify({rooms:inventory,unassigned},null,2))}</pre></details>`;
  }
  controlsHtml(item,s){
    const a=s.attributes,type=item.type;
    if(type==='light'){
      const modes=a.supported_color_modes || [],color=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m));
      const rgb=a.rgb_color || [255,210,150],hex='#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
      return `${this.button('toggle',icon('power')+(s.state==='on'?' Turn off':' Turn on'))}<label>Brightness <output>${Math.round((a.brightness || 0)/2.55)}%</output><input type="range" min="1" max="100" value="${Math.round((a.brightness || 255)/2.55)}" data-control="brightness"></label>${color?`<label class="colour-picker">Colour<input type="color" value="${hex}" data-control="colour"></label><div class="live-swatches">${['#ffac58','#ff65a8','#a570ff','#4b9eff','#58e5be'].map(c=>`<button style="--swatch:${c}" data-colour="${c}" aria-label="Colour ${c}"></button>`).join('')}</div>`:''}${modes.some(m=>['color_temp','rgbw','rgbww','white'].includes(m))?`<div class="live-presets">${[['Warm white',2700],['Soft white',3000],['Pure white',4000],['Daylight',6500]].map(([n,k])=>`<button data-white="${k}">${n}</button>`).join('')}</div>`:''}`;
    }
    if(type==='climate')return `<div class="live-dial ${html(s.state)}">${this.button('temp-down','−','aria-label="Lower temperature"')}<strong>${html(a.temperature ?? a.target_temp_low ?? '–')}<small>°</small></strong>${this.button('temp-up','+','aria-label="Raise temperature"')}</div><p class="live-current">${Number.isFinite(a.current_temperature)?`Room ${a.current_temperature}°`:''}</p><label>Mode${this.select('hvac',a.hvac_modes || [],s.state)}</label>${a.fan_modes?.length?`<label>Fan${this.select('fan',a.fan_modes,a.fan_mode)}</label>`:''}`;
    if(type==='cover')return `<div class="live-presets">${this.button('cover-open','Open')}${this.button('cover-stop','Stop')}${this.button('cover-close','Close')}</div>${(a.supported_features & 4)?`<label>Position <output>${a.current_position ?? '–'}% open</output><input type="range" min="0" max="100" value="${a.current_position || 0}" data-control="position"></label>`:''}`;
    if(type==='lock')return `<p>${html(s.state)}</p>${a.code_format?'<label>Lock code<input type="password" data-lock-code autocomplete="off"></label>':''}${this.button('lock-toggle',s.state==='locked'?'Unlock':'Lock')}`;
    if(type==='media_player')return this.mediaHtml(item,s);
    return this.button('toggle',s.state==='on'?'Turn off':'Turn on');
  }
  mediaHtml(item,s){
    const a=s.attributes,entry=this.registry.entities.find(e=>e.entity_id===item.id),family=entry?.platform;
    const compatible=Object.values(this.hass.states).filter(other=>other.entity_id!==item.id && other.entity_id.startsWith('media_player.') && !unavailable(other) && this.registry.entities.find(e=>e.entity_id===other.entity_id)?.platform===family);
    const members=a.group_members || [],grouping=Boolean(a.supported_features & 524288);
    return `<div class="live-now">${safeLink(a.entity_picture)?`<img src="${html(safeLink(a.entity_picture))}" alt="">`:icon('music')}<h3>${html(a.media_title || a.source || 'Choose something to play')}</h3><p>${html(a.media_artist || '')}</p></div><div class="live-presets">${this.button('previous','Previous')}${this.button('play-pause',s.state==='playing'?'Pause':'Play')}${this.button('next','Next')}</div>${a.source_list?.length?`<label>Source${this.select('source',a.source_list,a.source)}</label>`:''}<label>Volume <output>${Math.round((a.volume_level || 0)*100)}%</output><input type="range" min="0" max="100" value="${Math.round((a.volume_level || 0)*100)}" data-control="volume"></label>${this.button('browse','Favourites & library')}${family==='music_assistant'?'<label>Search music<input data-search placeholder="Artist, album or track"></label>'+this.button('search','Search'):''}${this.modal.browse?`<div class="live-library">${this.modal.browse.map((b,i)=>`<button data-browse="${i}">${html(b.title || b.name)}${b.can_expand?' ›':''}</button>`).join('')}</div>`:''}${grouping?`<h3>Play in rooms</h3>${compatible.map(p=>`<div class="live-group-room"><label><input type="checkbox" data-member="${html(p.entity_id)}" ${members.includes(p.entity_id)?'checked':''}>${html(label(p))}</label>${members.includes(p.entity_id)?`<input aria-label="${html(label(p))} volume" type="range" min="0" max="100" value="${Math.round((p.attributes.volume_level || 0)*100)}" data-volume="${html(p.entity_id)}">`:''}</div>`).join('')}`:''}`;
  }
  pointerDown(e){
    this.held=null;
    const target=e.target.closest('[data-item],[data-room],[data-shortcut],[data-room-power]');if(!target || target.disabled)return;
    clearTimeout(this.holdTimer);this.held=null;this.holdStart={x:e.clientX,y:e.clientY};this.holding=true;
    this.holdTimer=setTimeout(()=>{this.held=target;this.holding=false;
      if(target.dataset.roomPower){this.modal={kind:'zones'};this.render();}
      else if(target.dataset.room){const id=target.dataset.room;if(!this.prefs.shortcuts.includes(id))this.prefs.shortcuts.push(id);this.save();this.render();}
      else if(target.dataset.shortcut){this.prefs.shortcuts=this.prefs.shortcuts.filter(id=>id!==target.dataset.shortcut);this.save();this.render();}
      else{const item=this.item(target.dataset.item);if(item && (item.type!=='light' || item.entities.some(id=>supportsLightSettings(this.state(id)))))this.openItem(item);}
    },550);
  }
  openItem(item){const back=this.modal?.kind==='fixtures'?this.modal:null;this.modal=item.fixtures?{kind:'fixtures',item}:{kind:'entity',id:item.id,...(back?{returnTo:back}:{})};this.render();if(item.type==='media_player' && item.role!=='video')this.loadFavourites(item.id);}
  async toggle(item){
    if(item.fixtures)return this.openItem(item);
    const s=this.itemState(item),ids=item.entities;
    if(item.type==='light' || item.type==='switch')return this.call(item.type,s.state==='on'?'turn_off':'turn_on',ids);
    if(item.type==='cover')return this.call('cover',['open','opening'].includes(s.state)?'close_cover':'open_cover',ids);
    if(item.type==='climate')return this.openItem(item);
    if(item.type==='lock'){if(s.attributes.code_format)return this.openItem(item);return this.call('lock',s.state==='locked'?'unlock':'lock',ids);}
    if(item.type==='scene')return this.call('scene','turn_on',ids);
    if(item.type==='camera'){this.modal={kind:'cctv'};return this.render();}
    this.openItem(item);
  }
  async click(e){
    this.holding=false;clearTimeout(this.holdTimer);
    if(this.held){this.held=null;e.preventDefault();return;}
    const t=e.target.closest('button');if(!t)return;
    if(t.dataset.roomPower)return this.roomOff(this.rooms.find(r=>r.id===t.dataset.roomPower));
    if(t.dataset.zoneOff)return this.roomOff(this.rooms.find(r=>r.id===t.dataset.zoneOff));
    if(t.dataset.christmasDevice && this.christmasTime && this.modal?.kind==='christmas'){
      const device=this.christmasDevices().find(item=>item.key===t.dataset.christmasDevice);
      if(device?.enabled)return this.call(device.domain,device.on?'turn_off':'turn_on',device.id);
      return;
    }
    if(t.dataset.zoneRoom || t.dataset.room || t.dataset.shortcut){
      this.roomId=t.dataset.zoneRoom || t.dataset.room || t.dataset.shortcut;this.screen=null;this.modal=null;
      this.rememberView();
      return this.render();
    }
    if(t.dataset.cameraOpen){this.modal={kind:'camera',id:t.dataset.cameraOpen};return this.render();}
    if(t.dataset.audioOpen){const i=this.item(t.dataset.audioOpen);if(i)return this.openItem(i);}
    if(t.dataset.audioBrowse){const i=this.item(t.dataset.audioBrowse);if(this.modal?.id!==i.id)this.openItem(i);this.modal.searchPlayer=null;return this.loadFavourites(i.id);}
    if(t.dataset.audioCommand)return this.audioCommand(t.dataset.audioId,t.dataset.audioCommand);
    if(t.dataset.inlineFavourite!==undefined)return this.playContent(this.favouritesFor(t.dataset.audioId)[Number(t.dataset.inlineFavourite)],t.dataset.audioId);
    if(t.dataset.stopPlayer)return this.stopPlayer(t.dataset.stopPlayer);
    if(t.dataset.item){const item=this.item(t.dataset.item);if(item)return this.toggle(item);}
    if(t.dataset.colour)return this.setColour(t.dataset.colour);
    if(t.dataset.white)return this.setWhite(Number(t.dataset.white));
    if(t.dataset.browse!==undefined)return this.browseChoice(Number(t.dataset.browse));
    const action=t.dataset.action;
    if(action==='clock-preview')return this.showClock();
    if(action==='clock-wake'){this.wakeClock();return this.render();}
    if(['rooms','cctv'].includes(action)){this.screen=action;this.modal=null;this.rememberView();return this.render();}
    if(['settings','wifi','zones'].includes(action)){this.modal={kind:action};return this.render();}
    if(action==='christmas' && this.christmasTime){this.modal={kind:'christmas'};return this.render();}
    if(action==='christmas-off' && this.christmasTime && this.modal?.kind==='christmas')return this.christmasOff();
    if(action==='close'){this.modal=this.modal.returnTo || null;return this.render();}
    if(action==='bell-close')return this.bell.close();
    if(action==='bell-ask-unlock' && this.bellCamera && this.state(this.config.doorbell_lock)?.state==='locked'){
      this.bellConfirm=true;this.bellMessage='';
      return this.updateDoorbellActions('[data-bell-code], [data-action="bell-unlock"]');
    }
    if(action==='bell-cancel-unlock'){this.bellConfirm=false;return this.updateDoorbellActions('[data-action="bell-ask-unlock"]');}
    if(action==='bell-unlock')return this.unlockDoorbellDoor();
    if(action==='dismiss'){this.error=null;return this.render();}
    if(action==='room-off')return this.roomOff(this.rooms.find(r=>r.id===this.roomId));
    if(action==='morning-radio')return this.morningRadio();
    if(action==='favourites'){const room=this.rooms.find(r=>r.id===this.roomId),i=this.item(room.audio);if(i)return this.openItem(i);}
    if(t.dataset.coverSelect){this.modal.cover=t.dataset.coverSelect;return this.render();}
    if(t.dataset.position!==undefined){const i=this.item(this.modal.id);return this.call('cover','set_cover_position',this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:i.entities,{position:Number(t.dataset.position)});}
    if(t.dataset.climateZone){const i=this.item(this.modal.id);if(i.heating_zones?.includes(t.dataset.climateZone)){this.modal.selectedClimate=t.dataset.climateZone;this.render();}return;}
    if(t.dataset.source){const i=this.item(this.modal.id);return this.call('media_player','select_source',i.entities,{source:i.role&&this.state(i.entities[0]).attributes.watch_sources?`${i.role==='video'?'watch':'listen'}::${t.dataset.source}`:t.dataset.source});}
    return this.clickAction(action);
  }
  async clickAction(action){
    const item=this.item(this.modal?.id);if(!item)return;const s=this.itemState(item),ids=item.entities;
    if(action==='toggle')return this.toggle(item);
    if(action==='climate-power'){if(s.state!=='off'){this.prefs.climate[ids[0]]=s.state;if(Number.isFinite(s.attributes.temperature))this.prefs.climate_targets[ids[0]]=s.attributes.temperature;this.save();}const success=await this.call('climate','set_hvac_mode',ids,{hvac_mode:s.state==='off'?lastClimateMode(s,this.prefs.climate[ids[0]]):'off'});if(success && s.state==='off' && Number.isFinite(this.prefs.climate_targets[ids[0]]))return this.call('climate','set_temperature',ids,{temperature:this.prefs.climate_targets[ids[0]]});return;}
    if(action==='lock-toggle')return this.call('lock',s.state==='locked'?'unlock':'lock',ids,{...(this.shadowRoot.querySelector('[data-lock-code]')?.value?{code:this.shadowRoot.querySelector('[data-lock-code]').value}:{})});
    if(action?.startsWith('cover-'))return this.call('cover',{ 'cover-open':'open_cover','cover-stop':'stop_cover','cover-close':'close_cover'}[action],this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:ids);
    if(action==='temp-up' || action==='temp-down'){const a=s.attributes,current=a.temperature;if(!Number.isFinite(current)){this.error='This climate device does not expose a single target temperature.';return this.render();}return this.call('climate','set_temperature',ids,{temperature:Math.max(a.min_temp ?? 5,Math.min(a.max_temp ?? 35,current+(action==='temp-up'?1:-1)*(a.target_temp_step || .5)))});}
    const mediaActions={'play-pause':s.state==='playing'?'media_pause':'media_play',previous:'media_previous_track',next:'media_next_track'};
    if(mediaActions[action]){const route=this.config.audio_routes?.[ids[0]];return this.call('media_player',mediaActions[action],route&&this.state(ids[0])?.attributes.source===route.source?route.player:ids);}
    if(action==='media-off')return this.stopPlayer(item.id);
    if(action==='browse')return this.browse();
    if(action==='search')return this.search();
  }
  async change(e){
    const t=e.target;if(t.dataset.pref){this.prefs[t.dataset.pref]=t.value;return this.save();}
    const setting=t.dataset.setting;
    if(setting==='christmas_time' && this.config.christmas_time_entity){
      return this.call('input_boolean',t.checked?'turn_on':'turn_off',this.config.christmas_time_entity);
    }
    if(setting==='christmas_time' || /^christmas_plug_[12]$/.test(setting)){
      if(setting==='christmas_time')this.prefs.christmas_time=t.checked;
      else {
        const tree=setting.at(-1),other=this.christmasPlug(tree==='1'?'2':'1');
        if(t.value && (!t.value.startsWith('switch.') || t.value===other))return;
        (this.prefs.christmas_plugs ||= {})[tree]=t.value;
      }
      this.save();this.render();
      this.shadowRoot.querySelector(`[data-setting="${setting}"]`)?.focus();
      return;
    }
    if(setting==='idle_minutes' || setting==='camera_grid_mode'){this.prefs[setting]=t.value;this.save();this.resetIdleTimer();return;}
    if(['start_room','doorbell_entity','doorbell_camera'].includes(setting)){this.prefs[setting]=t.value;this.save();return;}
    if(t.dataset.volume)return this.call('media_player','volume_set',t.dataset.volume,{volume_level:Number(t.value)/100});
    const item=this.item(this.modal?.id);if(!item)return;
    if(setting==='hvac')return this.call('climate','set_hvac_mode',item.entities,{hvac_mode:t.value});
    if(setting==='fan')return this.call('climate','set_fan_mode',item.entities,{fan_mode:t.value});
    if(setting==='source')return this.call('media_player','select_source',item.entities,{source:item.role&&this.state(item.entities[0]).attributes.listen_sources?`${item.role==='video'?'watch':'listen'}::${t.value}`:t.value});
    if(t.dataset.control==='brightness')return this.call('light',Number(t.value)===0?'turn_off':'turn_on',item.entities,Number(t.value)===0?{}:{brightness_pct:Number(t.value)});
    if(t.dataset.control==='hue'){const hsv=colourHSV(this.itemState(item).attributes.rgb_color);return this.call('light','turn_on',item.entities,{rgb_color:rgbFromHue(Number(t.value),hsv.s,hsv.v)});}
    if(t.dataset.control==='colour')return this.setColour(t.value);
    if(t.dataset.control==='position')return this.call('cover','set_cover_position',this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:item.entities,{position:Number(t.value)});
    if(t.dataset.control==='volume' || t.dataset.volume)return this.call('media_player','volume_set',t.dataset.volume || item.entities,{volume_level:Number(t.value)/100});
    if(t.dataset.member){if(t.checked)return this.call('media_player','join',item.entities,{group_members:[t.dataset.member]});return this.call('media_player','unjoin',t.dataset.member);}
  }
  async setColour(hex){const item=this.item(this.modal.id);return this.call('light','turn_on',item.entities,{rgb_color:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))});}
  async setWhite(kelvin){const item=this.item(this.modal.id);for(const id of item.entities){const a=this.state(id).attributes,m=a.supported_color_modes || [];const data=m.includes('color_temp')?{color_temp_kelvin:Math.max(a.min_color_temp_kelvin || 2000,Math.min(a.max_color_temp_kelvin || 6500,kelvin))}:m.includes('rgbww')?{rgbww_color:[0,0,0,Math.round((6500-kelvin)/4500*255),Math.round((kelvin-2000)/4500*255)]}:m.includes('rgbw')?{rgbw_color:kelvin===4000?[0,0,0,255]:[255,kelvin<3500?180:240,kelvin<3500?95:255,255]}:{white:255};await this.call('light','turn_on',id,data);}}
  async browse(content){
    try{const id=this.modal.id;const result=await this.hass.callWS({type:'media_player/browse_media',entity_id:this.entity(id),...(content?{media_content_id:content.media_content_id,media_content_type:content.media_content_type}:{})});if(this.modal?.id!==id)return;this.modal.browse=result.children || [];this.render();}catch(e){this.error=e.message;this.render();}
  }
  async browseChoice(index){const content=(this.modal.browse || this.favouritesFor(this.modal.id))[index];if(content.can_expand)return this.browse(content);return this.playContent(content,this.modal.id,this.modal.searchPlayer);}
  async playContent(content,id,searchPlayer){if(!content)return;const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),c4=content.media_content_type==='control4_favourite';
    const success=searchPlayer&&content.uri?await this.call('music_assistant','play_media',searchPlayer,{media_id:content.uri,enqueue:'replace'}):content.source?await this.call('media_player','select_source',player,{source:content.source}):await this.call('media_player','play_media',c4?this.entity(id):player,{media_content_id:content.media_content_id || content.uri,media_content_type:content.media_content_type || content.media_type || 'music'});
    if(success && route && !c4 && this.state(id)?.attributes.source!==route.source)await this.call('media_player','select_source',this.entity(id),{source:`listen::${route.source}`});
  }
  async search(){
    const query=this.shadowRoot.querySelector('[data-search]')?.value;if(!query?.trim())return;
    const modal=this.modal,player=this.searchPlayer(modal.id);if(!player)return;
    modal.query=query;modal.searching=true;this.render();
    try{const entry=this.registry.entities.find(e=>e.entity_id===player);const result=await this.hass.callWS({type:'call_service',domain:'music_assistant',service:'search',service_data:{config_entry_id:entry.config_entry_id,name:query,media_type:['track','album','artist','playlist'],limit:8},return_response:true});if(this.modal!==modal)return;modal.searchPlayer=player;modal.browse=Object.values(result.response || {}).flat().filter(i=>i && typeof i==='object' && i.uri).map(i=>({...i,can_play:true}));}catch(e){this.error=e.message;}finally{modal.searching=false;if(this.modal===modal)this.render();}
  }
  searchPlayer(id){const actual=this.entity(id),library=this.config.audio_routes?.[actual]?.player || actual,target=this.config.music_assistant_players?.[library] || library;return this.registry.entities.find(e=>e.entity_id===target)?.platform==='music_assistant'?target:null;}
  async stopPlayer(id){
    const s=this.state(id);if(unavailable(s))return;
    if((s.attributes.group_members || []).length>1 && !await this.call('media_player','unjoin',id))return;
    return this.call('media_player',(s.attributes.supported_features&128)?'turn_off':'media_stop',id);
  }
  async audioCommand(id,action){const item=this.item(id);if(!item)return;if(action==='media-off')return this.stopPlayer(id);const s=this.itemState(item),route=this.config.audio_routes?.[item.entities[0]],target=route&&this.state(item.entities[0])?.attributes.source===route.source?route.player:item.entities;return this.call('media_player',s.state==='playing'?'media_pause':'media_play',target);}
  async roomOff(room){if(!room)return;const targets=[...new Set(room.off_entities || room.controls.filter(id=>id.startsWith('light.') || id.startsWith('media_player.')))];for(const id of targets){const domain=id.split('.')[0];if(domain==='media_player'){await this.stopPlayer(id);continue;}if(['light','switch','climate'].includes(domain))await this.call(domain,'turn_off',id);}}
  async loadFavourites(id){
    const immediate=this.favouritesFor(id);if(immediate.length){this.modal.browse=immediate;this.render();return;}
    const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),source=this.state(player),platform=this.registry.entities.find(e=>e.entity_id===player)?.platform;
    if(platform==='sonos' && source?.attributes.source_list?.length){const allowed=this.config.favourite_names;this.modal.browse=source.attributes.source_list.filter(name=>name!=='Line-in' && (!allowed || allowed.includes(name))).map(name=>({title:name,source:name,media_content_type:'music',can_play:true}));this.render();return;}
    const favourites=this.state(id)?.attributes.favourites;
    if(favourites?.length){this.modal.browse=favourites.map(f=>({title:f.name || f.title,media_content_id:String(f.id ?? f.favourite_id),media_content_type:'control4_favourite',can_play:true}));this.render();return;}
    try{const root=await this.hass.callWS({type:'media_player/browse_media',entity_id:player});if(this.modal?.id!==id)return;
      const favourite=(root.children || []).find(c=>/favou?rites|radio/i.test(c.title));
      const content=favourite?await this.hass.callWS({type:'media_player/browse_media',entity_id:player,media_content_id:favourite.media_content_id,media_content_type:favourite.media_content_type}):root;
      if(this.modal?.id===id){this.modal.browse=content.children || [];this.render();}
    }catch{/* Browsing is optional on some Control4 sources; keep source selection available. */}
  }
  favouritesFor(id){const favourites=this.state(id)?.attributes.favourites;if(favourites?.length)return favourites.filter(f=>f.availability!=='unavailable').map(f=>({title:f.name || f.title,subtitle:f.subtitle,media_content_id:String(f.id ?? f.favourite_id),media_content_type:'control4_favourite',can_play:true}));const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),s=this.state(player),platform=this.registry.entities.find(e=>e.entity_id===player)?.platform;if(platform!=='sonos')return [];return (s?.attributes.source_list || []).filter(name=>name!=='Line-in' && (!this.config.favourite_names || this.config.favourite_names.includes(name))).map(name=>({title:name,source:name,media_content_type:'music',can_play:true}));}
  async morningRadio(){
    const room=this.rooms.find(r=>r.id===this.roomId),action=room.morning_radio;
    if(action?.service){const [domain,service]=action.service.split('.');return this.call(domain,service,null,action.data || {});}
    if(action?.sequence){for(const step of action.sequence){const [domain,service]=step.service.split('.');if(!await this.call(domain,service,null,step.data || {}))return;}return;}
    this.error='Morning Radio needs its private playback action configured.';this.render();
  }
  async adjustTemperature(direction){const item=this.item(this.modal?.id);if(!item)return;const a=this.itemState(item).attributes;const target=a.temperature;if(!Number.isFinite(target))return;return this.call('climate','set_temperature',item.entities,{temperature:Math.max(a.min_temp ?? 5,Math.min(a.max_temp ?? 35,target+direction*(a.target_temp_step || .5)))});}
  startGesture(event){
    const t=event.target.closest('[data-temperature-dial],[data-colour-pad]');if(!t || event.button!==0)return;
    const item=this.item(this.modal?.id);if(!item)return;event.preventDefault();this.holding=true;t.setPointerCapture(event.pointerId);
    const rect=t.getBoundingClientRect(),a=this.itemState(item).attributes,dial=t.hasAttribute('data-temperature-dial'),hsv=colourHSV(a.rgb_color);let next;
    const update=e=>{if(dial){const min=a.min_temp ?? 5,max=a.max_temp ?? 35,step=a.target_temp_step || .5,angle=Math.max(-135,Math.min(135,Math.atan2(e.clientX-rect.left-rect.width/2,-(e.clientY-rect.top-rect.height/2))*180/Math.PI));next=Math.round((min+(angle+135)/270*(max-min))/step)*step;t.style.setProperty('--angle',`${angle}deg`);t.setAttribute('aria-valuenow',next);t.querySelector('[data-dial-value]').textContent=next.toFixed(1);}else{const sat=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),val=1-Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));next=rgbFromHue(hsv.h,sat,val);t.style.setProperty('--sat',`${sat*100}%`);t.style.setProperty('--val',`${(1-val)*100}%`);}};
    const cleanup=()=>{t.removeEventListener('pointermove',update);t.removeEventListener('pointerup',finish);t.removeEventListener('pointercancel',cancel);this.holding=false;if(t.hasPointerCapture(event.pointerId))t.releasePointerCapture(event.pointerId);};
    const finish=()=>{cleanup();if(dial)this.call('climate','set_temperature',item.entities,{temperature:next});else this.call('light','turn_on',item.entities,{rgb_color:next});};
    const cancel=()=>{cleanup();this.render();};t.addEventListener('pointermove',update);t.addEventListener('pointerup',finish);t.addEventListener('pointercancel',cancel);update(event);
  }
  async mountHeating(){
    const slot=this.shadowRoot.querySelector('[data-heating-card]');
    if(!slot)return;
    try{
      const helpers=await window.loadCardHelpers();
      if(!slot.isConnected)return;
      const card=helpers.createCardElement(this.config.heating_cards[slot.dataset.heatingCard]);
      this.heatingCard=card;
      card.hass=this.hass;
      slot.replaceChildren(card);
    }catch{
      if(slot.isConnected)slot.textContent='Heating controls are unavailable.';
    }
  }
  async mountCameras(){
    const surface=this.shadowRoot.querySelector('.live-doorbell') || this.shadowRoot.querySelector('.camera-sheet') || this.shadowRoot;
    const slots=[...surface.querySelectorAll('[data-camera]')].filter(slot=>!slot.firstElementChild);
    if(!slots.length)return;
    const doorbell=this.prefs.doorbell_camera || this.config.doorbell_camera;
    const front=slots.find(slot=>slot.dataset.camera===doorbell && slot.dataset.cameraView!=='auto');
    if(front){
      slots.splice(slots.indexOf(front),1);
      slots.unshift(front);
    }
    const grid=surface===this.shadowRoot && this.screen==='cctv';
    for(const [slot] of this.cameras)if(!slot.isConnected)this.cameras.delete(slot);
    try{
      const helpers=await window.loadCardHelpers();
      for(const slot of slots){
        if(!slot.isConnected)break;
        if(slot.firstElementChild)continue;
        const original=slot.dataset.camera;
        const preview=slot.hasAttribute('data-camera-preview') && this.config.camera_previews?.[original];
        const id=preview && !unavailable(this.state(preview))?preview:original;
        const view=slot.dataset.cameraView || 'live';
        const card=helpers.createCardElement({type:'picture-entity',entity:id,camera_view:view,aspect_ratio:'16:9',show_name:false,show_state:false,tap_action:{action:'none'},hold_action:{action:'none'}});
        card.style.cssText='--ha-card-background:#101714;--primary-background-color:#101714;--ha-card-border-width:0;--ha-card-border-radius:0';
        this.cameras.set(slot,card);
        card.hass=this.hass;
        slot.append(card);
        // Give the doorbell a head start before negotiating the remaining streams.
        if(view==='live' && slots.length>1 && (slot===front || grid)){
          await new Promise(resolve=>setTimeout(resolve,slot===front?950:120));
        }
      }
    }catch(e){for(const slot of slots)if(slot.isConnected && !slot.firstElementChild)slot.textContent=`Camera could not load: ${e.message}`;}
  }
  getCardSize(){return 12;}
}
LiveWallPanel.prototype.baseControlsHtml=LiveWallPanel.prototype.controlsHtml;
Object.assign(LiveWallPanel.prototype,approvedDesign);
if(!customElements.get('ha-wall-panel-live'))customElements.define('ha-wall-panel-live',LiveWallPanel);
window.customCards ||= [];
window.customCards.push({type:'ha-wall-panel-live',name:'Wall Panel',description:'Room controls with device preferences and doorbell camera takeover.'});
