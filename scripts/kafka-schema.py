#!/usr/bin/env python3
"""Write src/stdlib/kafka_schema.txt from the message files of Apache Kafka.

Unpack `common/message` from a kafka-clients JAR, then pass that folder:

    python3 -I scripts/kafka-schema.py <folder> src/stdlib/kafka_schema.txt

Each line describes one request that a client can send to a server:

    <number> <name> <versions> <compact versions> <who answers>|<request>|<reply>

A field is `name=type`, then `,2+` for its versions, `,n3+` for the versions
that allow null, `,t0:3+` for a tag and `,d-1` for a default. `*` marks a list
and parentheses hold the fields of an object.
"""
import json
import re
import sys
from pathlib import Path

TYPES = {"bool": "b", "int8": "1", "int16": "2", "uint16": "u", "int32": "4", "uint32": "v", "int64": "8",
         "float64": "f", "string": "s", "bytes": "y", "records": "r", "uuid": "i"}
# Kafka refuses a program that does not say what it is.
NAMES = {"ClientSoftwareName": "blasto", "ClientSoftwareVersion": "1"}
# Who has to answer: the leader of a partition, the coordinator of a group or a
# transaction, or the controller. Any server can answer the rest.
WHO = {
    "L": "Produce Fetch ListOffsets DeleteRecords OffsetForLeaderEpoch DescribeProducers ShareFetch ShareAcknowledge",
    "G": "OffsetCommit OffsetFetch JoinGroup Heartbeat LeaveGroup SyncGroup DescribeGroups DeleteGroups OffsetDelete "
         "TxnOffsetCommit ConsumerGroupHeartbeat ConsumerGroupDescribe ShareGroupHeartbeat ShareGroupDescribe "
         "StreamsGroupHeartbeat StreamsGroupDescribe DescribeShareGroupOffsets AlterShareGroupOffsets DeleteShareGroupOffsets",
    "T": "InitProducerId AddPartitionsToTxn AddOffsetsToTxn EndTxn DescribeTransactions",
    "C": "CreateTopics DeleteTopics CreatePartitions ElectLeaders AlterConfigs IncrementalAlterConfigs "
         "AlterPartitionReassignments ListPartitionReassignments AlterClientQuotas AlterUserScramCredentials UpdateFeatures "
         "CreateAcls DeleteAcls",
}


def load(path):
    message = json.loads(re.sub(r"^\s*//.*$", "", path.read_text(), flags=re.M))
    return message, {item["name"]: item["fields"] for item in message.get("commonStructs", [])}


def small(name):
    return name[0].lower() + name[1:]


def field(item, shared):
    kind = item["type"]
    many = kind.startswith("[]")
    kind = kind.removeprefix("[]")
    text = f"{small(item['name'])}={'*' * many}"
    if kind in TYPES:
        text += TYPES[kind]
    else:
        text += f"({fields(item.get('fields') or shared[kind], shared)})"
    if item["versions"] != "0+":
        text += f",{item['versions']}"
    if item.get("nullableVersions"):
        text += f",n{item['nullableVersions']}"
    if "tag" in item:
        text += f",t{item['tag']}:{item['taggedVersions']}"
    default = NAMES.get(item["name"], item.get("default"))
    if default not in (None, "", "0", 0, "false", False):
        default = str(default)
        text += f",d{int(default, 16) if default.startswith('0x') else default}"
    return text


def fields(items, shared):
    return " ".join(field(item, shared) for item in items if item["versions"] != "none")


def main(folder, target):
    lines = []
    for path in Path(folder).glob("*Request.json"):
        request, shared = load(path)
        if "broker" not in request.get("listeners", []) or request["validVersions"] == "none":
            continue
        reply, others = load(path.with_name(path.name.replace("Request", "Response")))
        name = request["name"].removesuffix("Request")
        first, _, last = request["validVersions"].partition("-")
        last = int(last or first) - bool(request.get("latestVersionUnstable"))
        if last < int(first):
            continue
        who = next((letter for letter, names in WHO.items() if name in names.split()), "A")
        head = f"{request['apiKey']} {name} {first}-{last} {request['flexibleVersions']} {who}"
        lines.append((request["apiKey"], f"{head}|{fields(request['fields'], shared)}|{fields(reply['fields'], others)}\n"))
    Path(target).write_text("".join(line for _, line in sorted(lines)))


main(*sys.argv[1:])
