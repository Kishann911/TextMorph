export interface TextBox {
    id: string;
    text: string;
    confidence: number;
    bbox: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    vertices?: { x: number; y: number }[];
}

export interface TextLine extends TextBox {
    wordIds: string[];
    words?: TextBox[];
}
