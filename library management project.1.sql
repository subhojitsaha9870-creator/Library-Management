-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: dbms_project_library_management_system
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admin`
--

DROP TABLE IF EXISTS `admin`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `admin` (
  `M_ID` varchar(20) DEFAULT NULL,
  `code` varchar(20) NOT NULL,
  `Name` varchar(20) DEFAULT NULL,
  `Ph_No` varchar(20) DEFAULT NULL,
  `Email` varchar(30) DEFAULT NULL,
  PRIMARY KEY (`code`),
  KEY `M_ID` (`M_ID`),
  CONSTRAINT `admin_ibfk_1` FOREIGN KEY (`M_ID`) REFERENCES `membership` (`M_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admin`
--

LOCK TABLES `admin` WRITE;
/*!40000 ALTER TABLE `admin` DISABLE KEYS */;
INSERT INTO `admin` VALUES ('LIB-16-000000000001','ADM-17-0001','Raghav Chadda','+91 9564875136','raghavch9534@gmail.com'),('LIB-16-000000000002','ADM-17-0002','Saraswati Ghosh','+91 4682594859','saraswatighosh1@gmail.com');
/*!40000 ALTER TABLE `admin` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book`
--

DROP TABLE IF EXISTS `book`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `book` (
  `Sl_No` int DEFAULT NULL,
  `B_ID` varchar(10) NOT NULL,
  `A_Name` varchar(50) DEFAULT NULL,
  `B_Name` varchar(250) DEFAULT NULL,
  `price` decimal(10,2) NOT NULL,
  PRIMARY KEY (`B_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book`
--

LOCK TABLES `book` WRITE;
/*!40000 ALTER TABLE `book` DISABLE KEYS */;
INSERT INTO `book` VALUES (1,'BK-26-0001','Dr R.D. Sharma','Objective Mathematics for JEE & Competitive Exams',1095.00),(2,'BK-26-0002','Dr R.D. Sharma','Objective Mathematics for JEE & Competitive Exams',1095.00),(3,'BK-26-0003','Dr R.D. Sharma','Objective Mathematics for JEE & Competitive Exams',1095.00),(4,'BK-26-0004','Dr R.D. Sharma','Objective Mathematics for JEE & Competitive Exams',1095.00),(5,'BK-26-0005','Dr R.D. Sharma','Objective Mathematics for JEE & Competitive Exams',1095.00),(6,'BK-26-0006','Dr R.S. Aggarwal','Quantitative Aptitude for Competitive Examinations',499.00),(7,'BK-26-0007','Dr R.S. Aggarwal','Quantitative Aptitude for Competitive Examinations',499.00),(8,'BK-26-0008','Dr R.S. Aggarwal','Quantitative Aptitude for Competitive Examinations',499.00),(9,'BK-26-0009','Amit M. Agarwal','Arihant Skills in Mathematics: Play with Graphs',466.00),(10,'BK-26-0010','Amit M. Agarwal','Arihant Skills in Mathematics: Play with Graphs',466.00),(11,'BK-26-0011','Amit M. Agarwal','Arihant Skills in Mathematics: Play with Graphs',466.00),(12,'BK-26-0012','Dr. R. Nageswara Rao','Core Python Programming',945.00),(13,'BK-26-0013','Dr. R. Nageswara Rao','Core Python Programming',945.00),(14,'BK-26-0014','Dr. R. Nageswara Rao','Core Python Programming',945.00),(15,'BK-26-0015','Wes McKinney','Python for Data Analysis',1650.00),(16,'BK-26-0016','Wes McKinney','Python for Data Analysis',1650.00),(17,'BK-26-0017','Dr.Sarika Agarwal & Vivek Gupta','Java for Web Development',1999.00),(18,'BK-26-0018','Dr. Sarika Agarwal & Vivek Gupta','Java for Web Development',1999.00),(19,'BK-26-0019','Dr. Sarika Agarwal & Vivek Gupta','Java for Web Development',1999.00),(20,'BK-26-0020','Jessica Minnick','Responsive Web Design With HTML 5 & CSS',11722.00),(21,'BK-26-0021','Jessica Minnick','Responsive Web Design With HTML 5 & CSS',11722.00),(22,'BK-26-0022','JTerry Felke-Morris','Web Development And Design Foundations With by Terry Felke-Morris',2879.00),(23,'BK-26-0023','JTerry Felke-Morris','Web Development And Design Foundations With by Terry Felke-Morris',2879.00),(24,'BK-26-0024','JTerry Felke-Morris','Web Development And Design Foundations With by Terry Felke-Morris',2879.00),(25,'BK-26-0025','Stuart Russell & Peter Norvig','Artificial Intelligence: A Modern Approach, Global Edition',7374.00),(26,'BK-26-0026','Stuart Russell & Peter Norvig','Artificial Intelligence: A Modern Approach, Global Edition',7374.00),(27,'BK-26-0027','Subashri Vasudevan','Deep Learning 1st Edition 2021 Softbound',10084.00),(28,'BK-26-0028','Subashri Vasudevan','Deep Learning 1st Edition 2021 Softbound',10084.00),(29,'BK-26-0029','Academic Industry Panel','Artificial Intelligence & Machine Learning: Foundations And Applications',3200.00),(30,'BK-26-0030','Academic Industry Panel','Artificial Intelligence & Machine Learning: Foundations And Applications',3200.00),(31,'BK-26-0031','Dr. Alan Clements','Computer Organization & Architecture',731.00),(32,'BK-26-0032','Dr. Alan Clements','Computer Organization & Architecture',731.00),(33,'BK-26-0033','Dr. Alan Clements','Computer Organization & Architecture',731.00),(34,'BK-26-0034','Arcler Education Panel','Computer Fundamentals, Architecture, and Organization by Arcler Press, Library Binding',20945.00),(35,'BK-26-0035','Arcler Education Panel','Computer Fundamentals, Architecture, and Organization by Arcler Press, Library Binding',20945.00),(36,'BK-26-0036','Dr. Pranabananda Chakraborty','Computer Organisation and Architecture',12224.00),(37,'BK-26-0037','Dr. Pranabananda Chakraborty','Computer Organisation and Architecture',12224.00),(38,'BK-26-0038','Ramez Elmasri & Shamkant B. Navathe','Fundamentals Of Database Systems',700.00),(39,'BK-26-0039','Ramez Elmasri & Shamkant B. Navathe','Fundamentals Of Database Systems',700.00),(40,'BK-26-0040','Raghu Ramakrishnan & Johannes Gehrke','Database Management Systems',1699.00),(41,'BK-26-0041','Raghu Ramakrishnan & Johannes Gehrke','Database Management Systems',1699.00),(42,'BK-26-0042','Heikki Topi & Ramesh Venkataraman','Modern Database Management, Global Edition',10849.00),(43,'BK-26-0043','Heikki Topi & Ramesh Venkataraman','Modern Database Management, Global Edition',10849.00),(44,'BK-26-0044','Dr. Mark L. Gillenson','Fundamentals of Database Management Systems',49298.00);
/*!40000 ALTER TABLE `book` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `book_issue`
--

DROP TABLE IF EXISTS `book_issue`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `book_issue` (
  `B_ID` varchar(20) DEFAULT NULL,
  `M_ID` varchar(20) DEFAULT NULL,
  `B_Issue` date NOT NULL,
  `B_Return` date NOT NULL,
  KEY `B_ID` (`B_ID`),
  KEY `M_ID` (`M_ID`),
  CONSTRAINT `book_issue_ibfk_1` FOREIGN KEY (`B_ID`) REFERENCES `book` (`B_ID`),
  CONSTRAINT `book_issue_ibfk_2` FOREIGN KEY (`M_ID`) REFERENCES `membership` (`M_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `book_issue`
--

LOCK TABLES `book_issue` WRITE;
/*!40000 ALTER TABLE `book_issue` DISABLE KEYS */;
/*!40000 ALTER TABLE `book_issue` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `faculty`
--

DROP TABLE IF EXISTS `faculty`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `faculty` (
  `M_ID` varchar(20) DEFAULT NULL,
  `code` varchar(20) NOT NULL,
  `Name` varchar(20) DEFAULT NULL,
  `Ph_No` varchar(20) DEFAULT NULL,
  `Email` varchar(30) DEFAULT NULL,
  PRIMARY KEY (`code`),
  KEY `M_ID` (`M_ID`),
  CONSTRAINT `faculty_ibfk_1` FOREIGN KEY (`M_ID`) REFERENCES `membership` (`M_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `faculty`
--

LOCK TABLES `faculty` WRITE;
/*!40000 ALTER TABLE `faculty` DISABLE KEYS */;
INSERT INTO `faculty` VALUES ('LIB-16-000000000003','FACT-17-0001','Arjo Chatterjee','+91 1548962597','arjochatt@gmail.com'),('LIB-16-000000000004','FACT-17-0002','Rahul Roy','+91 9536492467','rahul235@gmail.com'),('LIB-16-000000000005','FACT-17-0003','Rohan Achariya','+91 1548962597','arjochatt@gmail.com'),('LIB-16-000000000006','FACT-17-0004','Sreyashi Saha','+91 6479245564','sreyosaha@gmail.com'),('LIB-16-000000000007','FACT-17-0005','Payel Chakraborty','+91 9465651375','payel165@gmail.com'),('LIB-16-000000000008','FACT-17-0006',' Ram Sharma','+91 2649956534','ramsharma21@gmail.com'),('LIB-16-000000000009','FACT-17-0007','Rohit Maity','+91 6985594710','Rohit594@gmail.com'),('LIB-16-000000000010','FACT-17-0008','Krishna Das','+91 6498536782','krishdas45@gmail.com'),('LIB-16-000000000011','FACT-17-0009','Kiran Das','+91 9457662489','kiradas123@gmail.com'),('LIB-16-000000000012','FACT-17-0010','Avijit bannerjee','+91 9984652476','avijit5684@gmail.com');
/*!40000 ALTER TABLE `faculty` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `membership`
--

DROP TABLE IF EXISTS `membership`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `membership` (
  `Sl_No` int DEFAULT NULL,
  `M_ID` varchar(20) NOT NULL,
  PRIMARY KEY (`M_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `membership`
--

LOCK TABLES `membership` WRITE;
/*!40000 ALTER TABLE `membership` DISABLE KEYS */;
INSERT INTO `membership` VALUES (1,'LIB-16-000000000001'),(2,'LIB-16-000000000002'),(3,'LIB-16-000000000003'),(4,'LIB-16-000000000004'),(5,'LIB-16-000000000005'),(6,'LIB-16-000000000006'),(7,'LIB-16-000000000007'),(8,'LIB-16-000000000008'),(9,'LIB-16-000000000009'),(10,'LIB-16-000000000010'),(11,'LIB-16-000000000011'),(12,'LIB-16-000000000012'),(13,'LIB-16-000000000013'),(14,'LIB-16-000000000014'),(15,'LIB-16-000000000015'),(16,'LIB-16-000000000016'),(17,'LIB-16-000000000017'),(18,'LIB-16-000000000018'),(19,'LIB-16-000000000019'),(20,'LIB-16-000000000020'),(21,'LIB-16-000000000021'),(22,'LIB-16-000000000022'),(23,'LIB-16-000000000023'),(24,'LIB-16-000000000024');
/*!40000 ALTER TABLE `membership` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student`
--

DROP TABLE IF EXISTS `student`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `student` (
  `M_ID` varchar(20) DEFAULT NULL,
  `code` varchar(20) NOT NULL,
  `Name` varchar(20) DEFAULT NULL,
  `Ph_No` varchar(20) DEFAULT NULL,
  `Email` varchar(30) DEFAULT NULL,
  PRIMARY KEY (`code`),
  KEY `M_ID` (`M_ID`),
  CONSTRAINT `student_ibfk_1` FOREIGN KEY (`M_ID`) REFERENCES `membership` (`M_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student`
--

LOCK TABLES `student` WRITE;
/*!40000 ALTER TABLE `student` DISABLE KEYS */;
INSERT INTO `student` VALUES ('LIB-16-000000000013','STUD-MCA-20-0001','Debjit Ponda','+91 649848/718','debjit12@gmail.com'),('LIB-16-000000000014','STUD-MCA-20-0002','Anirban Guho','+91 94157456499','anirbang54@gmail.com'),('LIB-16-000000000015','STUD-MCA-20-0003','Titli Chatterjee','+91 9462254978','titlichat52@gmail.com'),('LIB-16-000000000016','STUD-MCA-20-0004','Dipankar Chowdhuree','+91 9844652314','dipakchow45@gmail.com'),('LIB-16-000000000017','STUD-MCA-20-0005','Sayantani Das','+91 9566647982','sayantani56@gmail.com'),('LIB-16-000000000018','STUD-MCA-20-0006','Arko Das','+91 9654477534','arkodas21@gmail.com'),('LIB-16-000000000019','STUD-MCA-20-0007','Myra Sen','+91 9886547123','myra745@gmail.com'),('LIB-16-000000000020','STUD-MCA-20-0008','Adarsh Raj','+91 9455574564','adarshraj12@gmail.com'),('LIB-16-000000000021','STUD-MCA-20-0009','Anaya Bansal','+91 9566423541','anaya25@gmail.com'),('LIB-16-000000000022','STUD-MCA-20-0010','Oindrila Sarkar','+91 9455645614','oindrila37@gmail.com'),('LIB-16-000000000023','STUD-MCA-20-0011','Hiya Chakrabarty','+91 8446521547','hiya6987@gmail.com'),('LIB-16-000000000024','STUD-MCA-20-0012','Pratyush Das','+91 8854623459','pratyush61@gmail.com');
/*!40000 ALTER TABLE `student` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-30 22:40:58
